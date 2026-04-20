import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { chat } from "../src/llm.js";
import { randomUUID } from "crypto";
import Database from "better-sqlite3";
import path from "path";

const BATCH_SIZE = 100;
const CHUNK_DELAY = 1500;
const TARGET_PEER = process.argv[2];
const STOP_DATE = process.argv[3] || "2024-01-01T00:00:00.000Z";

if (!TARGET_PEER) {
    console.error("❌ Bitte Ziel-User angeben: npx tsx scripts/migrate_private.ts <username/phone/ID>");
    process.exit(1);
}

const PRIVATE_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul. Dies ist ein PRIVATER 1-zu-1 Dialog.
Deine Aufgabe: Extrahiere Fakten aus diesem Dialog und ordne sie zwingend der korrekten Person via Telegram User-ID zu.

EXTRAKTIONS-REGELN (STRICT OBLIGATION):
1. IDENTITÄT (UID): Du musst zwingend die [UID:...] aus dem Text verwenden. Erfinde niemals eine ID (keine 0, 1 etc.).
2. FAKTEN: Was plant die Person? Welche Geräte nutzt sie? Ansichten/Meinungen? Privater Kontext ist erlaubt.
3. ISOLATION: Da dies privat ist, fasse dich präzise und neutral.

Antworte AUSSCHLIESSLICH im JSON-Format: 
{"facts": [{"person_id": "<NUMERISCHE ID>", "person": "Name", "text": "Extrahierter Fakt...", "category": "privat"}]}
`;

async function main() {
    console.log(`🚀 [PRIVATE MIGRATE] Starte Extraktion für Kontakt: ${TARGET_PEER}`);

    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    try { memDb.exec("ALTER TABLE user_facts ADD COLUMN status TEXT DEFAULT 'ACTIVE'"); } catch {}

    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();
    console.log("✅ [TELEGRAM] Verbunden.");

    let targetEntity;
    console.log(`🔎 Suche nach Entität für Input: "${TARGET_PEER}"...`);
    
    try {
        targetEntity = await client.getEntity(TARGET_PEER); // Versucht Username, Phone, oder echte ID.
    } catch (e: any) {
        console.log(`⚠️ Direkter Lookup fehlgeschlagen (${e.message}). Suche in Dialogen...`);
        const dialogs = await client.getDialogs({ limit: 1000 });
        for (const d of dialogs) {
            if (d.isUser && (d.title || d.name || "").toLowerCase().includes(TARGET_PEER.toLowerCase())) {
                targetEntity = d.entity;
                break;
            }
        }
    }

    if (!targetEntity) {
        console.log("⚠️ Letzter Versuch: Globale Kontaktsuche...");
        try {
            const searchResult = await client.invoke(new Api.contacts.Search({ q: TARGET_PEER, limit: 1 }));
            if ((searchResult as any).users.length > 0) {
                targetEntity = (searchResult as any).users[0];
            }
        } catch(e) {}
    }

    if (!targetEntity) {
        console.error(`❌ Konnte keinen User finden, dessen Name, Alias oder ID "${TARGET_PEER}" matcht.`);
        process.exit(1);
    }

    const peerId = (targetEntity as any).id.toString();
    const peerName = (targetEntity as any).firstName || (targetEntity as any).username || (targetEntity as any).title || "Unknown";
    console.log(`🎯 Ziel fixiert: ${peerName} (ID: ${peerId})`);

    let offsetId = 0;
    let totalAdded = 0;
    let processing = true;

    while (processing) {
        const messages = await client.getMessages(targetEntity, {
            limit: BATCH_SIZE,
            offsetId: offsetId,
        });

        if (messages.length === 0) {
            console.log("📭 Keine weiteren Nachrichten in der Historie gefunden.");
            break;
        }

        const transcriptLines = [];
        for (const msg of messages) {
            // FIX: IMMER offsetId updaten, auch wenn msg übersprungen wird!
            offsetId = msg.id;

            const timestamp = new Date(msg.date * 1000).toISOString();
            if (timestamp < STOP_DATE) {
                console.log(`\n🛑 [STOP] Anchor Date erreicht: ${timestamp}`);
                processing = false;
                break;
            }

            if (!msg.text || msg.text.trim() === "") {
                continue; // Bilder und Videos ohne Text ignorieren wir für den LLM-Prompt
            }

            const senderId = msg.senderId ? msg.senderId.toString() : "Unknown_ID";
            const isMe = msg.out;
            const senderName = isMe ? "Heinz (Ich)" : peerName;
            
            transcriptLines.push(`[UID:${senderId}] [${senderName}] (${timestamp}): ${msg.text}`);
        }

        if (transcriptLines.length === 0) {
            // Batch enthielt keine Text-Nachrichten (nur Medien). Wir machen einfach mit dem nächsten Batch weiter!
            if (!processing) break;
            console.log(`⏭️ Überspringe Batch: Enthielt ausschließlich Bilder/Videos. Suche weiter...`);
            continue;
        }

        const transcript = transcriptLines.reverse().join("\n");
        console.log(`\n🧠 Verarbeite Batch (${transcriptLines.length} Text-Nachrichten)...`);
        
        try {
            const response = await chat(
                [{ role: "user", content: `Analysiere diesen privaten Chat-Verlauf:\n\n${transcript}` }],
                PRIVATE_PROMPT,
                []
            );

            const textResponse = response.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
            const jsonStart = textResponse.indexOf("{");
            const jsonEnd = textResponse.lastIndexOf("}");
            
            if (jsonStart !== -1 && jsonEnd !== -1) {
                const parsed = JSON.parse(textResponse.substring(jsonStart, jsonEnd + 1));
                const facts = parsed.facts || [];

                for (const fact of facts) {
                    if (!fact.person_id || isNaN(Number(fact.person_id)) || fact.person_id == 0 || fact.person_id == 1) {
                        console.warn(`   ⚠️ Überspringe Fakt wegen illegaler ID (${fact.person_id}): ${fact.text}`);
                        continue;
                    }

                    memDb.prepare(`
                        INSERT INTO user_facts (id, user_id, user_name, fact, category, status, source_chat_id, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, 'PRIVATE', ?, datetime('now'), datetime('now'))
                    `).run(randomUUID(), fact.person_id.toString(), fact.person, fact.text, fact.category || "privat", 'DM_' + peerId);
                    
                    console.log(`   ✅ Gespeichert [${fact.person_id}]: ${fact.text}`);
                    totalAdded++;
                }
            } else {
                console.warn(`   ⚠️ LLM hat kein valides JSON geliefert.`);
            }
        } catch (e: any) {
            console.error(`   ❌ Batch Fehler: ${e.message}`);
        }

        if (!processing) break;
        await new Promise(r => setTimeout(r, CHUNK_DELAY));
    }

    console.log(`\n🏁 [PRIVATE MIGRATE] Abgeschlossen. ${totalAdded} Fakten isoliert und sicher gespeichert.`);
    memDb.close();
    await client.disconnect();
}

main().catch(err => {
    console.error("🔥 Fatal Error:", err);
    process.exit(1);
});
