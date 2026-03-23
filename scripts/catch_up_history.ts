/**
 * Offline Recovery: Catch-Up History Script
 * 
 * Fetches messages from monitored Telegram groups that were missed during
 * Jolie's downtime and inserts them into group_logs.sqlite with their
 * REAL timestamps (not CURRENT_TIMESTAMP).
 * 
 * Usage: npx tsx scripts/catch_up_history.ts [hours=24]
 */
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { logGroupMessage, getChatLoggerDB } from "../src/chat_logger.js";
import * as fs from "fs";
import * as path from "path";

const HOURS_BACK = Number(process.argv[2]) || 24;

// ─── Target Groups (Newsletter-relevant) ───────────────────────────────────
const TARGET_GROUPS = [
    { id: "-1001780819425", title: "RogerEUC PEV Tech Talk" },
    { id: "-1001323459693", title: "EUC AT" },
    { id: "-1001902304481", title: "EUC Tires chat" },
    { id: "-1002420417981", title: "Local EUC group rides" },
    { id: "-1003328326670", title: "My-Private-Office" }
];

async function catchUp() {
    console.log(`\n🔄 [CATCH-UP] Starting history recovery (last ${HOURS_BACK}h)...\n`);

    // 1. Connect
    let sessionString = config.telegramSession;
    const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
    if (fs.existsSync(SESSION_FILE)) {
        sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
    }

    const client = new TelegramClient(
        new StringSession(sessionString),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );

    await client.connect();
    console.log("✅ Connected to Telegram\n");

    // 2. Get the timestamp cutoff
    const cutoffTimestamp = Math.floor(Date.now() / 1000) - (HOURS_BACK * 3600);
    const cutoffDate = new Date(cutoffTimestamp * 1000);
    console.log(`📅 Cutoff: ${cutoffDate.toISOString()} (${HOURS_BACK}h ago)\n`);

    // 3. Get existing message timestamps to avoid duplicates
    const db = getChatLoggerDB();
    
    let totalInserted = 0;
    let totalSkipped = 0;

    for (const group of TARGET_GROUPS) {
        console.log(`⏳ Processing "${group.title}" (${group.id})...`);
        
        try {
            // Fetch recent messages (up to 500)
            const messages = await client.getMessages(group.id, { 
                limit: 500,
                offsetDate: Math.floor(Date.now() / 1000) // Start from now, go backwards
            });

            // Filter to only messages within our time window
            const relevantMessages = messages.filter(
                msg => msg.date && msg.date >= cutoffTimestamp && msg.message
            );

            console.log(`   Found ${relevantMessages.length} messages in time window (of ${messages.length} total).`);

            // Check for existing entries to avoid duplicates
            const existingTimestamps = new Set<string>();
            const existingRows = db.prepare(`
                SELECT timestamp FROM group_logs 
                WHERE chat_id = ? AND timestamp >= datetime(?, 'unixepoch')
            `).all(group.id, cutoffTimestamp) as { timestamp: string }[];
            
            for (const row of existingRows) {
                existingTimestamps.add(row.timestamp);
            }
            console.log(`   ${existingTimestamps.size} messages already in DB.`);

            let inserted = 0;
            let skipped = 0;

            for (const msg of relevantMessages) {
                if (!msg.message) { skipped++; continue; }

                // Convert Telegram timestamp to ISO string
                const msgDate = new Date(msg.date * 1000);
                const isoTimestamp = msgDate.toISOString().replace('T', ' ').replace('Z', '');

                // Simple duplicate check: same chat + similar timestamp
                if (existingTimestamps.has(isoTimestamp)) {
                    skipped++;
                    continue;
                }

                // Get sender name
                let senderName = "User";
                try {
                    const sender = msg.fromId ? await client.getEntity(msg.fromId) : null;
                    if (sender && "firstName" in sender) {
                        const rawName = (sender as Api.User).firstName || "User";
                        senderName = rawName.split(' ')[0];
                    }
                } catch { /* ignore entity resolution errors */ }

                // Log with REAL timestamp
                logGroupMessage(group.id, group.title, senderName, msg.message, isoTimestamp);
                inserted++;
            }

            totalInserted += inserted;
            totalSkipped += skipped;
            console.log(`   ✅ Inserted: ${inserted}, Skipped: ${skipped}\n`);

            // Rate limit safety: wait 1s between groups
            await new Promise(r => setTimeout(r, 1000));

        } catch (err: any) {
            console.error(`   ❌ Failed: ${err.message}\n`);
        }
    }

    await client.disconnect();
    console.log(`\n🚀 [CATCH-UP] Complete!`);
    console.log(`   Total inserted: ${totalInserted}`);
    console.log(`   Total skipped: ${totalSkipped}`);
    console.log(`   Database is ready for newsletter generation.\n`);
}

catchUp();
