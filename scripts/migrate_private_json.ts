import * as fs from "fs";
import * as path from "path";
import Database from "better-sqlite3";
import { chat } from "../src/llm.js";
import { randomUUID } from "crypto";
import "dotenv/config"; // Nur für LLM Keys

const BATCH_SIZE = 50;
const CHUNK_DELAY = 1500;
const JSON_PATH = process.argv[2];

if (!JSON_PATH || !fs.existsSync(JSON_PATH)) {
    console.error("❌ Bitte korrekten Pfad zur result.json angeben.");
    console.error("Nutzung: npx tsx scripts/migrate_private_json.ts <pfad/zur/result.json>");
    process.exit(1);
}

const PRIVATE_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul. Dies ist ein OFFLINE-EXPORT eines direkten 1-zu-1 Dialogs.
Deine Aufgabe: Extrahiere Fakten und ordne sie zwingend der korrekten Person via Telegram User-ID zu.

EXTRAKTIONS-REGELN (STRICT OBLIGATION):
1. IDENTITÄT (UID): Du musst zwingend die [UID:...] verwenden. Keine erfundenen IDs.
2. FAKTEN: Technische EUC Setups, geplante Rides, Meinungen und Präferenzen.
3. ISOLATION: Minimiere emotionalen Kontext, behalte nur die Kern-Information.

Antworte AUSSCHLIESSLICH im JSON-Format: 
{"facts": [{"person_id": "<NUMERISCHE ID>", "person": "Name", "text": "Extrahierter Fakt...", "category": "privat"}]}
`;

async function main() {
    console.log(`\n🛡️ [OFFLINE MIGRATION] Starte den lokalen JSON-Importer...`);
    console.log(`Es wird KEINE Verbindung zu Telegram aufgebaut. 100% Read-Only Lauflauf.\n`);

    const rawData = fs.readFileSync(JSON_PATH, "utf8");
    const exportData = JSON.parse(rawData);

    const peerName = exportData.name || "Unbekannter Chat";
    const peerId = exportData.id?.toString().replace(/[^0-9]/g, '') || "UNKNOWN_PEER";
    
    console.log(`🎯 Chat-Identität erkannt: ${peerName} (ID: ${peerId})`);
    
    const messages = exportData.messages || [];
    console.log(`📂 Lese ${messages.length} historische Nachrichten in den Speicher...\n`);

    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    try { memDb.exec("ALTER TABLE user_facts ADD COLUMN status TEXT DEFAULT 'ACTIVE'"); } catch {}

    let validTextMessages = messages.filter((m: any) => m.type === "message" && m.text && (typeof m.text === "string" ? m.text.trim() !== "" : Array.isArray(m.text)));
    console.log(`🔎 Davon sind ${validTextMessages.length} Nachrichten verwertbare Text-Nachrichten.\n`);

    let totalAdded = 0;

    for (let i = 0; i < validTextMessages.length; i += BATCH_SIZE) {
        const batch = validTextMessages.slice(i, i + BATCH_SIZE);
        const transcriptLines = [];

        for (const msg of batch) {
            let senderId = msg.from_id?.toString().replace(/[^0-9]/g, '') || "Unknown_ID";
            let senderName = msg.from || "Unbekannt";
            
            let text = "";
            if (typeof msg.text === "string") {
                text = msg.text;
            } else if (Array.isArray(msg.text)) {
                text = msg.text.map((part: any) => typeof part === "string" ? part : part.text).join("");
            }

            if (!text.trim()) continue;

            transcriptLines.push(`[UID:${senderId}] [${senderName}] (${msg.date}): ${text}`);
        }

        if (transcriptLines.length === 0) continue;

        const transcript = transcriptLines.join("\n");
        console.log(`🧠 LLM-Verarbeitung Batch ${Math.floor(i/BATCH_SIZE)+1} (Nachrichten ${i} bis ${Math.min(i+BATCH_SIZE, validTextMessages.length)})...`);
        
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
                        console.warn(`   ⚠️ Überspringe illegalen Fakt (${fact.person_id}): ${fact.text}`);
                        continue;
                    }

                    memDb.prepare(`
                        INSERT INTO user_facts (id, user_id, user_name, fact, category, status, source_chat_id, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, 'PRIVATE', ?, datetime('now'), datetime('now'))
                    `).run(randomUUID(), fact.person_id.toString(), fact.person, fact.text, fact.category || "privat", 'DM_JSON_' + peerId);
                    
                    console.log(`   ✅ [+1 Fakt von ${fact.person}]: ${fact.text.substring(0, 45)}...`);
                    totalAdded++;
                }
            }
        } catch (e: any) {
            console.error(`   ❌ Fehler beim LLM-Aufruf: ${e.message}`);
        }

        await new Promise(r => setTimeout(r, CHUNK_DELAY));
    }

    console.log(`\n🏁 [JSON MIGRATION] Abgeschlossen. ${totalAdded} rein private Fakten aus der Datei in die Quarantäne (Status "PRIVATE") gerettet.`);
    memDb.close();
}

main().catch(err => {
    console.error("🔥 Fatal Error:", err);
    process.exit(1);
});
