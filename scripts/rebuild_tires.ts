/**
 * 🛞 EUC Tires Sovereign Rebuild Script (V19.0)
 * 
 * Optimized with Checkpoint/Resume logic and Watchdog-Safety.
 */
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { getChatLoggerDB, logGroupMessage, setMigrationState } from "../src/chat_logger.js";
import { MigrationService } from "../src/migration_service.js";
import { config } from "../src/config.js";
import Database from "better-sqlite3";
import path from "path";
import * as fs from "fs";

const TARGET_CHAT_ID = "-1001902304481"; // EUC Tires chat
const START_DATE = "2024-01-01T00:00:00.000Z"; 
const CHECKPOINT_FILE = path.join(process.cwd(), "save", "audit", "rebuild_tires_checkpoint.json");

async function rebuild() {
    console.log("\n🛞 [REBUILD] Resuming Sovereign Rebuild for EUC Tires chat...");
    
    const checkpoint = fs.existsSync(CHECKPOINT_FILE) 
        ? JSON.parse(fs.readFileSync(CHECKPOINT_FILE, 'utf-8')) 
        : { phase: 'INIT', offsetId: 0, totalDownloaded: 0, batchesProcessed: 0 };

    const logDb = getChatLoggerDB();
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

    if (checkpoint.phase === 'INIT') {
        console.log("🧹 [CLEANUP] Removing old data for EUC Tires...");
        logDb.prepare("DELETE FROM group_logs WHERE chat_id = ?").run(TARGET_CHAT_ID);
        memDb.prepare("DELETE FROM user_facts WHERE source_chat_id = ?").run(TARGET_CHAT_ID);
        logDb.prepare("DELETE FROM migration_state WHERE chat_id = ?").run(TARGET_CHAT_ID);
        
        checkpoint.phase = 'DOWNLOAD';
        fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
        console.log("   ✅ Database cleaned. Starting Download Phase.");
    }

    // 2. DOWNLOAD (with Resume)
    if (checkpoint.phase === 'DOWNLOAD') {
        console.log("\n📥 [DOWNLOAD] Starting backfill from Offset ID:", checkpoint.offsetId);
        const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, {});
        await client.connect();

        let offsetId = checkpoint.offsetId;
        let total = checkpoint.totalDownloaded;

        while (true) {
            const messages = await client.getMessages(TARGET_CHAT_ID, { limit: 100, offsetId });
            if (messages.length === 0) break;

            for (const msg of messages) {
                const timestamp = new Date(msg.date * 1000).toISOString();
                if (timestamp < START_DATE) break;

                let senderName = "Unbekannt";
                try { 
                    const sender = await msg.getSender();
                    senderName = (sender as any)?.firstName || (sender as any)?.username || "Unbekannt";
                } catch {}

                const text = msg.text || msg.message || (msg as any).caption || "[Media/Other]";
                const userId = (msg.senderId || 0);

                logGroupMessage(TARGET_CHAT_ID, "EUC Tires chat", senderName, text, timestamp, msg.id, undefined, undefined, Number(userId));
                total++;
                offsetId = msg.id;

                if (total % 500 === 0) {
                    checkpoint.offsetId = offsetId;
                    checkpoint.totalDownloaded = total;
                    fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
                    process.stdout.write(`\r   📥 Progress: ${total} messages...`);
                }
            }
            if (messages.length < 100) break;
        }
        console.log(`\n   ✅ Download complete: ${total} messages.`);
        checkpoint.phase = 'MIGRATION';
        fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
        await client.disconnect();
    }

    // 3. MIGRATION (with Batch Counter)
    if (checkpoint.phase === 'MIGRATION') {
        console.log("\n🧠 [MIGRATION] Starting full re-processing with Gemini 2.0 Flash (Tire Focus)...");
        const migrator = MigrationService.getInstance();
        
        while (true) {
            const result = await migrator.runBatch(TARGET_CHAT_ID);
            if (!result || result.messagesProcessed === 0) break;

            checkpoint.batchesProcessed++;
            if (checkpoint.batchesProcessed % 10 === 0) {
                fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
                process.stdout.write(`\r   🧠 Progress: ${checkpoint.batchesProcessed * 30} messages processed...`);
            }
        }
        console.log("\n🏁 [FINISH] Rebuild complete for EUC Tires.");
        if (fs.existsSync(CHECKPOINT_FILE)) fs.unlinkSync(CHECKPOINT_FILE);
    }
}

rebuild().catch(console.error);
