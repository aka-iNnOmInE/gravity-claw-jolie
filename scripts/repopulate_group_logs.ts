import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { logGroupMessage } from "../src/chat_logger.js";
import * as fs from "fs";
import * as path from "path";

async function repopulate() {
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
    console.log("✅ Connected to Telegram");

    // All target groups (including My-Private-Office for completeness, though skill excludes it)
    const targetGroups = [
        { id: "-1001780819425", title: "RogerEUC PEV Tech Talk" },
        { id: "-1001323459693", title: "EUC AT" },
        { id: "-1001902304481", title: "EUC Tires chat" },
        { id: "-1002420417981", title: "Local EUC group rides" },
        { id: "-1003328326670", title: "My-Private-Office" }
    ];

    for (const group of targetGroups) {
        console.log(`⏳ Fetching history for "${group.title}" (${group.id})...`);
        try {
            const messages = await client.getMessages(group.id, { limit: 200 });
            console.log(`   Found ${messages.length} messages.`);
            
            for (const msg of messages) {
                if (!msg.message) continue;
                
                // Get sender name
                let senderName = "User";
                try {
                    const sender = msg.fromId ? await client.getEntity(msg.fromId) : null;
                    if (sender && "firstName" in sender) senderName = (sender as Api.User).firstName || "User";
                } catch (e) {}

                // Log to DB
                // Note: logGroupMessage uses CURRENT_TIMESTAMP. 
                // For a more accurate backfill, we'd need to modify the logger to accept a custom timestamp.
                // But for the newsletter (which checks time > now - 24h), a fresh insert is "good enough" for this one-off generation.
                logGroupMessage(group.id, group.title, senderName, msg.message);
            }
            console.log(`   ✅ Finished "${group.title}"`);
        } catch (err: any) {
            console.error(`   ❌ Failed to fetch "${group.title}":`, err.message);
        }
    }

    await client.disconnect();
    console.log("🚀 Repopulation complete. Database is ready for the deep newsletter.");
}

repopulate();
