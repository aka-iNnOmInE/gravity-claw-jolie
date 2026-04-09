/**
 * 👑 Module M – Phase 1: Channel Download & Re-Index
 * 
 * Downloads ALL text messages from a specific Telegram channel (with proper sender names),
 * stores them in the group_logs database, then runs the migration with person-attributed facts.
 * 
 * Usage: npx tsx scripts/download_channel.ts
 */
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { getChatLoggerDB, logGroupMessage, isMessageLogged, saveTopicName, getMigrationState, setMigrationState, logMigrationAudit } from "../src/chat_logger.js";
import { config } from "../src/config.js";
import Database from "better-sqlite3";
import path from "path";

// ─── Configuration ───────────────────────────────────────────────────────────
const TARGET_CHAT_ID = "-1001323459693"; // "EUC AT"
const CHUNK_SIZE = 100;
const CHUNK_DELAY = 800; 
const STOP_DATE = "2024-01-01T00:00:00.000Z"; // 🛑 Deep history anchor

// ─── EUC-Specific Fact Extraction Prompt ─────────────────────────────────────
const EUC_FACT_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul für eine EUC-Community (Electric Unicycle).
Deine Aufgabe: Extrahiere aus einem Chat-Transkript KONKRETE FAKTEN über die einzelnen Personen.

JEDER Fakt MUSS einer konkreten Person zugeordnet werden (Vorname/Nickname aus dem Tag [Name]).

EXTRAHIERE insbesondere:
- Welches EUC-Modell fährt die Person? (z.B. "Julian fährt einen Sherman L")
- Welche Ausrüstung nutzt sie? (Pads, Helm, Pedale, Ladegerät)
- Woher kommt sie / wo wohnt sie?
- Mit wem unternimmt sie Ausfahrten?
- Welche Reifen oder technischen Mods nutzt sie?
- Besondere Fähigkeiten oder Erfahrungsniveau?
- Geplante Events, Treffen oder Ausfahrten?
- Persönliche Eigenschaften die im Chat sichtbar werden?

REGELN:
- IMMER den Vornamen/Nick der Person im Fakt nennen.
- Jeder Fakt muss eigenständig verständlich sein.
- Ignoriere reine Medien-Nachrichten ([Media/Other]) und inhaltslose Nachrichten.
- Kategorisiere: "person", "ausrüstung", "wheel", "event", "technik", "ort", "sonstiges"
- Bei Gruppen-Events: Wer war dabei? Wer hat organisiert?

BEISPIEL:
Input: "[Tom]: Ich war gestern mit meiner Sherman L am Stadion unterwegs\\n[Markus]: Cool! Ich komm nächstes Mal mit meiner Lynx-S mit"
Output: {"facts": [
  {"person": "Tom", "text": "Tom fährt eine Sherman L", "category": "wheel"},
  {"person": "Tom", "text": "Tom war am Stadion unterwegs", "category": "ort"},
  {"person": "Markus", "text": "Markus fährt eine Lynx-S", "category": "wheel"},
  {"person": "Markus", "text": "Markus möchte nächstes Mal bei einer Ausfahrt dabei sein", "category": "event"}
]}

Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"person": "...", "text": "...", "category": "..."}]}`;

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
    console.log("🚀 [DOWNLOAD] Starting Channel Download & Re-Index...");
    console.log(`   Target: ${TARGET_CHAT_ID}`);
    
    // 1. Connect to Telegram
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();
    console.log("✅ [TELEGRAM] Connected.");

    // 2. Get channel info & topics
    const entity = await client.getEntity(TARGET_CHAT_ID);
    const chatTitle = (entity as any).title || "Unknown";
    console.log(`📂 [CHANNEL] ${chatTitle} (${TARGET_CHAT_ID})`);

    // Sync topic names
    try {
        const result = await client.invoke(
            new Api.channels.GetForumTopics({ channel: TARGET_CHAT_ID, limit: 500 }) // 🛡️ [V11.3] Max structure sync
        );
        if (result && (result as any).topics) {
            for (const topic of (result as any).topics) {
                if (topic.title) {
                    saveTopicName(TARGET_CHAT_ID, topic.id, topic.title);
                    console.log(`   📌 Topic ${topic.id}: ${topic.title}`);
                }
            }
        }
    } catch (e: any) {
        console.warn(`   ⚠️ Topic sync: ${e.message}`);
    }

    // 3. Purge old data for this chat (fresh start)
    const db = getChatLoggerDB();
    const deleted = db.prepare(`DELETE FROM group_logs WHERE chat_id = ?`).run(TARGET_CHAT_ID.toString());
    console.log(`🗑️ [CLEANUP] Deleted ${deleted.changes} old entries for fresh re-index.`);
    
    // Also reset migration state
    db.prepare(`DELETE FROM migration_state WHERE chat_id = ?`).run(TARGET_CHAT_ID.toString());
    db.prepare(`DELETE FROM migration_audit WHERE chat_id = ?`).run(TARGET_CHAT_ID.toString());

    // 4. Download ALL messages
    console.log("\n📥 [DOWNLOAD] Fetching all messages...");
    let offsetId = 0;
    let totalDownloaded = 0;
    let totalText = 0;

    while (true) {
        const messages = await client.getMessages(TARGET_CHAT_ID, {
            limit: CHUNK_SIZE,
            offsetId: offsetId,
        });

        if (messages.length === 0) break;

        for (const msg of messages) {
            // Resolve sender name properly
            let senderName = "Unbekannt";
            try {
                const sender = await msg.getSender();
                senderName = (sender as any)?.firstName 
                    || (sender as any)?.username 
                    || (sender as any)?.title 
                    || "Unbekannt";
            } catch { /* fallback */ }

            const text = msg.text || "[Media/Other]";
            const timestamp = new Date(msg.date * 1000).toISOString();
            
            // 🛑 [V11.3] STOP DATE Check
            if (timestamp < STOP_DATE) {
                console.log(`\n🛑 [STOP] Reached anchor date: ${timestamp}. Ending download.`);
                break;
            }

            // Extract Topic ID (Thread support)
            const replyTo = msg.replyTo as Api.MessageReplyHeader;
            const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

            if (!isMessageLogged(TARGET_CHAT_ID, msg.id)) {
                logGroupMessage(TARGET_CHAT_ID, chatTitle, senderName, text, timestamp, msg.id, topicId);
                totalDownloaded++;
                if (text !== "[Media/Other]") totalText++;
            }

            offsetId = msg.id;
        }

        // Final outer loop break if we passed the stop date
        const lastMsgInChunk = messages[messages.length - 1];
        if (new Date(lastMsgInChunk.date * 1000).toISOString() < STOP_DATE) break;

        console.log(`   ... ${totalDownloaded} messages (${totalText} with text)`);
        if (messages.length < CHUNK_SIZE) break;
        await new Promise(r => setTimeout(r, CHUNK_DELAY));
    }

    console.log(`\n✅ [DOWNLOAD] Complete: ${totalDownloaded} messages, ${totalText} with text content.`);

    // 5. Show summary
    const topicStats = db.prepare(`
        SELECT gl.topic_id, tn.topic_title, COUNT(*) as cnt,
               SUM(CASE WHEN gl.text != '[Media/Other]' THEN 1 ELSE 0 END) as text_cnt
        FROM group_logs gl
        LEFT JOIN topic_names tn ON gl.chat_id = tn.chat_id AND gl.topic_id = tn.topic_id
        WHERE gl.chat_id = ?
        GROUP BY gl.topic_id ORDER BY cnt DESC
    `).all(TARGET_CHAT_ID.toString());

    console.log("\n📊 Topic Distribution:");
    for (const t of topicStats) {
        console.log(`   ${(t as any).topic_title || "General"}: ${(t as any).cnt} total, ${(t as any).text_cnt} text`);
    }

    // 6. Show sample with real names
    console.log("\n📝 Sample Messages (first 10 with text):");
    const samples = db.prepare(`
        SELECT user_name, text, timestamp, topic_id 
        FROM group_logs 
        WHERE chat_id = ? AND text != '[Media/Other]'
        ORDER BY timestamp ASC LIMIT 10
    `).all(TARGET_CHAT_ID.toString());
    for (const m of samples) {
        console.log(`   [${(m as any).user_name}] ${(m as any).text?.substring(0, 100)}`);
    }

    await client.disconnect();
    console.log("\n🏁 [DOWNLOAD] Phase 1 complete. Ready for migration (Phase 2).");
    console.log("   Run: npx tsx scripts/migrate_channel.ts");
}

main().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
