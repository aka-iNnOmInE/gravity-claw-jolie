/**
 * 👑 Module M – Phase 2: Person-Attributed EUC Fact Migration
 * 
 * Processes downloaded channel messages and extracts person-specific facts
 * using the EUC-tailored prompt. Uses checkpointing for resumability.
 * 
 * Usage: npx tsx scripts/migrate_channel.ts
 */
import { getChatLoggerDB, getTopicName, getMigrationState, setMigrationState, logMigrationAudit } from "../src/chat_logger.js";
import { chat } from "../src/llm.js";
import { addMemory as addVectorMemory } from "../src/vector_store.js";
import { randomUUID } from "crypto";
import { config } from "../src/config.js";
import Database from "better-sqlite3";
import path from "path";

// ─── Configuration ───────────────────────────────────────────────────────────
const TARGET_CHAT_ID = "-1002420417981";
const BATCH_SIZE = 30; // Smaller batches = better quality extraction
const BATCH_DELAY_MS = 1500;
const TEST_LIMIT = 999999; // 🔓 [V11.2] FULL PASS ACTIVE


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
- Ignoriere reine URLs ohne Kontext.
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
    console.log("🚀 [MIGRATE] Starting persona-based EUC Fact Migration...");
    
    const db = getChatLoggerDB();
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    
    // Ensure user_facts table exists
    memDb.exec(`
            CREATE TABLE IF NOT EXISTS user_facts (
                id TEXT PRIMARY KEY,
                user_name TEXT NOT NULL,
                fact TEXT NOT NULL,
                vector_id TEXT,
                category TEXT,
                status TEXT DEFAULT 'ACTIVE',
                source_chat_id TEXT,
                source_topic_id TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
    `);

    // Get all topics for this chat
    const topics = db.prepare(`
        SELECT DISTINCT topic_id FROM group_logs WHERE chat_id = ? AND text != '[Media/Other]'
    `).all(TARGET_CHAT_ID) as any[];

    let grandTotalFacts = 0;
    let batchesProcessed = 0; // 🧪 [V11.2] Testlauf-Counter

    for (const topicRow of topics) {
        if (batchesProcessed >= TEST_LIMIT) break;
        const topicId = topicRow.topic_id || "general";
        const topicName = getTopicName(TARGET_CHAT_ID, topicId) || (topicId === "general" ? "General / small talk" : `Thema ${topicId}`);

        // Check checkpoint
        const lastProcessed = getMigrationState(TARGET_CHAT_ID, topicId);
        const statusMsg = lastProcessed ? `(Fortsetzen ab ${lastProcessed})` : "(Neu-Start)";
        console.log(`\n📌 [TOPIC] ${topicName} (ID: ${topicId}) ${statusMsg}`);

        // Fetch text-only messages after checkpoint
        const query = lastProcessed
            ? `SELECT user_name, text, timestamp FROM group_logs 
               WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general'))
               AND text != '[Media/Other]' AND timestamp > ?
               ORDER BY timestamp ASC`
            : `SELECT user_name, text, timestamp FROM group_logs 
               WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general'))
               AND text != '[Media/Other]'
               ORDER BY timestamp ASC`;

        const params = lastProcessed 
            ? [TARGET_CHAT_ID, topicId, topicId, lastProcessed] 
            : [TARGET_CHAT_ID, topicId, topicId];
        const messages = db.prepare(query).all(...params) as any[];

        if (messages.length === 0) {
            console.log(`   ✅ Bereits vollständig verarbeitet.`);
            continue;
        }

        console.log(`   📊 ${messages.length} Text-Nachrichten zu verarbeiten.`);

        for (let i = 0; i < messages.length; i += BATCH_SIZE) {
            const batch = messages.slice(i, i + BATCH_SIZE);
            const batchStart = batch[0].timestamp;
            const batchEnd = batch[batch.length - 1].timestamp;
            const batchNum = Math.floor(i / BATCH_SIZE) + 1;
            const totalBatches = Math.ceil(messages.length / BATCH_SIZE);

            // Build context-rich transcript WITH person tags
            const transcript = batch.map(m => `[${m.user_name}]: ${m.text}`).join("\n");

            console.log(`   🔄 Batch ${batchNum}/${totalBatches} (${batch.length} msgs, ${batchStart} → ${batchEnd})`);

            try {
                // Call LLM for fact extraction
                const response = await chat(
                    [{ role: "user", content: `Analysiere dieses Chat-Transkript aus dem Bereich "${topicName}" der EUC-Community "Local EUC group rides":\n\n${transcript}` }],
                    EUC_FACT_PROMPT,
                    [],
                    "auto"
                );

                const text = response.content
                    .filter((b) => b.type === "text")
                    .map((b) => (b as any).text)
                    .join("");

                // Robust JSON extraction
                const jsonStart = text.indexOf("{");
                const jsonEnd = text.lastIndexOf("}");
                if (jsonStart === -1 || jsonEnd === -1) {
                    console.log(`      ⚠️ Keine JSON-Antwort, überspringe.`);
                    setMigrationState(TARGET_CHAT_ID, topicId, batchEnd);
                    continue;
                }

                const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
                const facts = (parsed.facts || []).filter(
                    (f: any) => f.text && typeof f.text === "string" && f.text.length > 5 && f.person
                );

                // Store facts per person
                let batchAdded = 0;
                for (const fact of facts) {
                    const factId = randomUUID();
                    const userName = fact.person;
                    const factText = fact.text;
                    const category = fact.category || "sonstiges";

                    memDb.prepare(`
                        INSERT INTO user_facts (id, user_name, fact, category, status, source_chat_id, source_topic_id, created_at, updated_at)
                        VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))
                    `).run(factId, userName, factText, category, TARGET_CHAT_ID, topicId.toString());

                    // Vector store (non-blocking, continue on error)
                    try {
                        await addVectorMemory(factText, "user_fact", "migration_v11");
                    } catch { /* non-critical */ }

                    batchAdded++;
                }

                grandTotalFacts += batchAdded;
                console.log(`      ✅ +${batchAdded} Fakten (Gesamt: ${grandTotalFacts})`);

                // Audit & Checkpoint
                logMigrationAudit({
                    chat_id: TARGET_CHAT_ID,
                    topic_id: topicId,
                    batch_start: batchStart,
                    batch_end: batchEnd,
                    model_id: "auto-migration",
                    added: batchAdded,
                    updated: 0,
                    deleted: 0,
                    conflicted: 0
                });

                setMigrationState(TARGET_CHAT_ID, topicId, batchEnd);
                batchesProcessed++;
                if (batchesProcessed >= TEST_LIMIT) break;

            } catch (err: any) {
                console.error(`      ❌ Fehler: ${err.message}`);
                // Save progress so far and break this topic
                if (i > 0) {
                    const lastSafe = messages[i - 1].timestamp;
                    setMigrationState(TARGET_CHAT_ID, topicId, lastSafe);
                }
                break;
            }

            await new Promise(r => setTimeout(r, BATCH_DELAY_MS));
        }
    }

    console.log(`\n🏁 [MIGRATE] Migration abgeschlossen. ${grandTotalFacts} Fakten insgesamt extrahiert.`);
    memDb.close();
}

main().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
