/**
 * 🛠️ Local EUC group rides Sovereign Rebuild Script (V18.2)
 * 
 * Rebuilds the entire history of Local EUC group rides with:
 * - Full Caption Support (V18.1 Fix)
 * - Improved Identity Resolution
 * - Gemini 2.0 Flash (Analysis)
 * - Free Nvidia Embeddings (Memory)
 */
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { getChatLoggerDB, logGroupMessage, isMessageLogged, saveTopicName, setMigrationState } from "../src/chat_logger.js";
import { MigrationService } from "../src/migration_service.js";
import { config } from "../src/config.js";
import Database from "better-sqlite3";
import path from "path";
import * as fs from "fs";

const TARGET_CHAT_ID = "-1002420417981"; // Local EUC group rides
const START_DATE = "2024-01-01T00:00:00.000Z"; 

async function rebuild() {
    console.log("\n👑 [REBUILD] Starting Sovereign Rebuild for Local EUC group rides...");
    console.log(`   Target: ${TARGET_CHAT_ID}`);
    console.log(`   Model: google/gemini-2.0-flash-001`);
    console.log(`   Embeddings: nvidia/llama-nemotron-embed-vl-1b-v2:free (FREE)\n`);

    const logDb = getChatLoggerDB();
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

    // 1. CLEANUP
    console.log("🧹 [CLEANUP] Removing old data for Local EUC group rides...");
    const delLogs = logDb.prepare("DELETE FROM group_logs WHERE chat_id = ?").run(TARGET_CHAT_ID);
    const delFacts = memDb.prepare("DELETE FROM user_facts WHERE source_chat_id = ?").run(TARGET_CHAT_ID);
    logDb.prepare("DELETE FROM migration_state WHERE chat_id = ?").run(TARGET_CHAT_ID);
    logDb.prepare("DELETE FROM migration_audit WHERE chat_id = ?").run(TARGET_CHAT_ID);
    
    console.log(`   ✅ Deleted ${delLogs.changes} log entries.`);
    console.log(`   ✅ Deleted ${delFacts.changes} existing facts.`);

    // 2. DOWNLOAD
    console.log("\n📥 [DOWNLOAD] Starting fresh backfill...");
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    const entity = await client.getEntity(TARGET_CHAT_ID);
    const chatTitle = (entity as any).title || "Local EUC group rides";

    let offsetId = 0;
    let totalDownloaded = 0;

    while (true) {
        const messages = await client.getMessages(TARGET_CHAT_ID, {
            limit: 100,
            offsetId: offsetId,
        });

        if (messages.length === 0) break;

        for (const msg of messages) {
            let sender = null;
            try {
                sender = await msg.getSender();
                if (!sender && msg.fromId) {
                    sender = await client.getEntity(msg.fromId);
                }
            } catch { /* fallback */ }

            const senderName = (sender as any)?.firstName 
                || (sender as any)?.username 
                || (sender as any)?.title 
                || "Unbekannt";
            const userId = (msg.senderId || (msg.fromId as any)?.userId || 0);

            // [V18.1 FIX] Captions and Text
            const text = msg.text || msg.message || (msg as any).caption || "[Media/Other]";
            const timestamp = new Date(msg.date * 1000).toISOString();
            
            if (timestamp < START_DATE) break;

            const replyTo = msg.replyTo as Api.MessageReplyHeader;
            const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

            logGroupMessage(TARGET_CHAT_ID, chatTitle, senderName, text, timestamp, msg.id, topicId, undefined, Number(userId));
            totalDownloaded++;
            offsetId = msg.id;
        }

        const lastMsg = messages[messages.length - 1];
        if (new Date(lastMsg.date * 1000).toISOString() < START_DATE) break;
        
        process.stdout.write(`\r   📥 Fetched ${totalDownloaded} messages...`);
        if (messages.length < 100) break;
    }
    console.log(`\n   ✅ Download complete: ${totalDownloaded} messages.`);
    await client.disconnect();

    // 3. MIGRATION
    console.log("\n🧠 [MIGRATION] Starting full re-processing with Gemini 2.0 Flash...");
    const migrator = MigrationService.getInstance();
    
    let totalFactsExtracted = 0;
    let batchCount = 0;
    while (true) {
        // Run batch for all topics in this channel
        const result = await migrator.runBatch(TARGET_CHAT_ID);
        if (!result || result.messagesProcessed === 0) {
            // Check if there are still unprocessed messages (to be sure)
            break; 
        }
        
        totalFactsExtracted += result.added;
        batchCount++;
        process.stdout.write(`\r   🧠 Batches: ${batchCount} | Msgs: ${batchCount * 30} | Facts: ${totalFactsExtracted}...`);
    }

    console.log(`\n\n🏁 [FINISH] Rebuild complete for Local EUC group rides.`);
    console.log(`   Final stats: ${totalDownloaded} messages scanned, ${totalFactsExtracted} facts stored.`);
    memDb.close();
}

rebuild().catch(console.error);
