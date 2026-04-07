import { getChatLoggerDB, getTopicName, getMigrationState, setMigrationState, logMigrationAudit } from "../src/chat_logger.js";
import { MemoryManager } from "../src/memory_manager.js";
import { NEWSLETTER_GOVERNANCE } from "../src/newsletter_governance.js";
import { config } from "../src/config.js";

/**
 * 👑 Module M: Historic Memory Migration (V11.2) - Sovereign Control Edition
 * 
 * Migrates facts from historic group messages into the new V11.0 Atomic Fact Store.
 * Features: 
 * - Checkpointing (Resumable)
 * - Audit Logging (Model-specific tracking)
 * - Per-Topic Isolation
 */
async function runMigration() {
    console.log("🚀 [MIGRATION] Starting Module M (V11.2): Sovereign Memory Backfill...");
    
    const db = getChatLoggerDB();
    const memMgr = MemoryManager.getInstance();
    const monitoredIds = Object.keys(NEWSLETTER_GOVERNANCE.CHANNELS);

    for (const chatId of monitoredIds) {
        const chatTitle = NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
        console.log(`\n📂 [MIGRATION] Processing Chat: ${chatTitle} (${chatId})`);

        // 1. Get all unique topics for this chat
        const topics = db.prepare(`SELECT DISTINCT topic_id FROM group_logs WHERE chat_id = ?`).all(chatId) as any[];
        
        for (const topicRow of topics) {
            const topicId = topicRow.topic_id || "general";
            const topicName = getTopicName(chatId, topicId) || (topicId === "general" ? "General" : `Thema ${topicId}`);
            
            // 🛡️ [V11.2] Load Checkpoint
            const lastProcessed = getMigrationState(chatId, topicId);
            const checkpointDesc = lastProcessed ? `(Fortsetzen ab ${lastProcessed})` : "(Neu-Start)";
            console.log(`   🧱 [TOPIC] ${topicName} ${checkpointDesc}`);

            // 2. Fetch messages in batches (Häppchen-Prinzip), starting after checkpoint
            const query = lastProcessed 
                ? `SELECT user_name, text, timestamp FROM group_logs 
                   WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general'))
                   AND timestamp > ?
                   ORDER BY timestamp ASC`
                : `SELECT user_name, text, timestamp FROM group_logs 
                   WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general'))
                   ORDER BY timestamp ASC`;
            
            const params = lastProcessed ? [chatId, topicId, topicId, lastProcessed] : [chatId, topicId, topicId];
            const messages = db.prepare(query).all(...params) as any[];

            if (messages.length === 0) {
                console.log(`      ✅ Alles auf dem neuesten Stand.`);
                continue;
            }

            const BATCH_SIZE = 50; 
            for (let i = 0; i < messages.length; i += BATCH_SIZE) {
                const batch = messages.slice(i, i + BATCH_SIZE);
                const batchStart = batch[0].timestamp;
                const batchEnd = batch[batch.length - 1].timestamp;
                
                // 3. Construct Context-Rich Transcript
                const transcript = batch.map(m => `[${m.user_name}]: ${m.text}`).join("\n");
                const context = `Archiv-Import V11.2 (Sovereign) | Bereich: '${topicName}' | Zeit: ${batchStart}`;

                console.log(`      🔄 Batch ${Math.floor(i/BATCH_SIZE)+1}/${Math.ceil(messages.length/BATCH_SIZE)} (${batchStart} -> ${batchEnd})...`);

                try {
                    // 4. Trigger Atomic Memory Processing in Silent Mode
                    const result = await memMgr.processInteraction(
                        "Community-Gehirn", 
                        transcript, 
                        "Informationen aus dem Archiv wurden verarbeitet.", 
                        true, // silentMode = true
                        context,
                        { chatId: chatId.toString(), topicId: topicId.toString() }
                    );

                    // 🛡️ [V11.2] Audit & State Update
                    logMigrationAudit({
                        chat_id: chatId.toString(),
                        topic_id: topicId.toString(),
                        batch_start: batchStart,
                        batch_end: batchEnd,
                        model_id: "scouting-auto", // Will be replaced by actual model if we pass it 
                        added: result.added.length,
                        updated: result.updated.length,
                        deleted: result.deleted.length,
                        conflicted: result.clarifications.length 
                    });

                    // Update checkpoint for resumability
                    setMigrationState(chatId, topicId, batchEnd);

                } catch (err: any) {
                    console.error(`      ❌ Fehler im Batch: ${err.message}`);
                    break; // Stop topic processing on fatal LLM error (limit hit etc)
                }

                // Small delay to prevent LLM rate limits
                await new Promise(r => setTimeout(r, 1000));
            }
        }
    }

    console.log("\n✅ [MIGRATION] Modul M (V11.2) abgeschlossen.");
}

// Security Check: Only run if not imported as module
if (import.meta.url.endsWith("migrate_memory_v11.ts") || process.argv[1]?.endsWith("migrate_memory_v11.ts")) {
    runMigration().catch(err => {
        console.error("🔥 [MIGRATION] Fataler Fehler:", err);
        process.exit(1);
    });
}
