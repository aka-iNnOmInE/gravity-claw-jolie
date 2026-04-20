import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { logGroupMessage, identifyMedia } from "../src/chat_logger.js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

// [V12.5] Security & Path Normalization
(process as any).cwd = () => "C:\\Users\\heinz\\Desktop\\Gravity Claw";
dotenv.config({ path: path.join(process.cwd(), ".env") });

const TARGET_CHANNEL = "-1002420417981"; // Local EUC group rides
const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
const sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
const session = new StringSession(sessionString);
const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });

async function run() {
    console.log("🚀 [DOWNLOAD] Starte vollständigen Re-Scan für Prio 2...");
    await client.connect();
    
    const chat = await client.getEntity(TARGET_CHANNEL) as any;
    const chatTitle = chat.title || "Local EUC group rides";

    let offsetId = 0;
    let totalFetched = 0;
    let pollsFound = 0;

    while (true) {
        const messages = await client.getMessages(TARGET_CHANNEL, {
            limit: 100,
            offsetId: offsetId,
        });

        if (messages.length === 0) break;

        for (const msg of messages) {
            const text = identifyMedia(msg);
            if (text.startsWith("[POLL]") || text.startsWith("[ACTION]")) {
                pollsFound++;
            }

            const sender = await msg.getSender();
            const senderName = (sender as any)?.firstName || (sender as any)?.username || "Unbekannt";
            const userId = Number(msg.senderId || 0);
            
            logGroupMessage(
                TARGET_CHANNEL,
                chatTitle,
                senderName,
                text,
                new Date(msg.date * 1000).toISOString(),
                msg.id,
                undefined, // topicId
                undefined, // metadata
                userId
            );
            totalFetched++;
            offsetId = msg.id;
        }

        process.stdout.write(`\r📥 Fortschritt: ${totalFetched} Nachrichten | Polls/Events: ${pollsFound}...`);
        if (messages.length < 100) break;
    }

    console.log(`\n\n✅ [DOWNLOAD] Fertig. ${totalFetched} Nachrichten (inkl. ${pollsFound} Polls/Events) geloggt.`);
    await client.disconnect();
    process.exit(0);
}

run().catch(err => {
    console.error("❌ Download fehlgeschlagen:", err);
    process.exit(1);
});
