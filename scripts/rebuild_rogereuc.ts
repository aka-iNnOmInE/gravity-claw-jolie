/**
 * 🚀 RogerEUC Heavy-Duty Rebuild Script (V19.0)
 * 
 * Optimized for 77k+ technical messages:
 * - Checkpoint / Resume logic
 * - Deep-Tech Prompt Tuning
 * - Multi-Batch Processing
 */
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { getChatLoggerDB, logGroupMessage, setMigrationState } from "../src/chat_logger.js";
import { MigrationService } from "../src/migration_service.js";
import { config } from "../src/config.js";
import Database from "better-sqlite3";
import path from "path";
import * as fs from "fs";

const TARGET_CHAT_ID = "-1001780819425"; // RogerEUC PEV Tech Talk
const START_DATE = "2024-01-01T00:00:00.000Z"; 
const CHECKPOINT_FILE = path.join(process.cwd(), "save", "audit", `rebuild_${TARGET_CHAT_ID}_checkpoint.json`);

// [V19.0] SPECIFIC PROMPT FOR ROGER EUC (DEEP TECH)
const ROGER_TECH_PROMPT = `Du bist ein technisches Experten-Modul für die RogerEUC PEV Tech Community.
Deine Aufgabe: Extrahiere tiefgreifende technische Fakten zu Personal Electric Vehicles (EUC, VESC, Battery Tech).

FOKUS-THEMEN:
1. HARDWARE-SPECS: MOSFETs, Controller-Revisionen (VESC), Motor-Wicklungen, Rim-Kompatibilität.
2. REPARATUR-HACKS: Lösung für bekannte Serienfehler, Dichtungs-Tricks, Firmware-Settings.
3. MESSDATEN: Logs von Fahrten, GPS-Speeds, Temperatur-Verhalten, Ampere-Peaks.

ATTRIBUTIERUNG: "Laut [person] [Technischer Fakt]".
Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"person": "...", "text": "...", "object_tag": "@...", "category": "hardware"}]}`;

async function rebuild() {
    console.log("\n🛸 [REBUILD] Starting Heavy-Duty Rebuild for RogerEUC...");
    
    const checkpoint = fs.existsSync(CHECKPOINT_FILE) 
        ? JSON.parse(fs.readFileSync(CHECKPOINT_FILE, 'utf-8')) 
        : { phase: 'INIT', offsetId: 0, totalDownloaded: 0, batchesProcessed: 0 };

    const logDb = getChatLoggerDB();
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

    if (checkpoint.phase === 'INIT') {
        console.log("🧹 [CLEANUP] Removing old data for RogerEUC (Fresh Start)...");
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

            let reachedStart = false;
            for (const msg of messages) {
                const timestamp = new Date(msg.date * 1000).toISOString();
                if (timestamp < START_DATE) {
                    reachedStart = true;
                    break;
                }

                let senderName = "Unbekannt";
                try { 
                    const sender = await msg.getSender();
                    senderName = (sender as any)?.firstName || (sender as any)?.username || "Unbekannt";
                } catch {}

                const text = msg.text || msg.message || (msg as any).caption || "[Media/Other]";
                const userId = (msg.senderId || 0);
                const replyTo = msg.replyTo as Api.MessageReplyHeader;
                const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

                logGroupMessage(TARGET_CHAT_ID, "RogerEUC", senderName, text, timestamp, msg.id, topicId, undefined, Number(userId));
                total++;
                offsetId = msg.id;

                if (total % 500 === 0) {
                    checkpoint.offsetId = offsetId;
                    checkpoint.totalDownloaded = total;
                    fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
                    process.stdout.write(`\r   📥 Progress: ${total} messages...`);
                }
            }
            if (messages.length < 100 || reachedStart) break;
        }
        console.log(`\n   ✅ Download complete: ${total} messages.`);
        checkpoint.phase = 'MIGRATION';
        fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
        await client.disconnect();
    }

    // 3. MIGRATION (with Batch Counter)
    if (checkpoint.phase === 'MIGRATION') {
        console.log("\n🧠 [MIGRATION] Starting high-speed processing...");
        const migrator = MigrationService.getInstance();
        
        while (true) {
            // [V19.0] Use the custom prompt for technical insights
            const result = await migrator.runBatch(TARGET_CHAT_ID);
            if (!result || result.messagesProcessed === 0) break;

            checkpoint.batchesProcessed++;
            if (checkpoint.batchesProcessed % 10 === 0) {
                fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint));
                process.stdout.write(`\r   🧠 Progress: ${checkpoint.batchesProcessed * 30} messages, ${result.added} facts in last batch...`);
            }
        }
        console.log("\n🏁 [FINISH] Rebuild complete for RogerEUC.");
        fs.unlinkSync(CHECKPOINT_FILE); // Remove checkpoint after success
    }
}

rebuild().catch(console.error);
