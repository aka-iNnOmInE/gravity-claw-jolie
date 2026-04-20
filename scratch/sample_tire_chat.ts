import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

const TARGET_ID = "-1001902304481";

async function sampleTireChat() {
    console.log("🔍 [SAMPLE] Fetching technical snapshots from Tire Chat...");
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    const messages = await client.getMessages(TARGET_ID, { limit: 50 });

    console.log(`\n📋 [CONTENT ANALYSIS] Last 50 messages:`);
    for (const msg of messages) {
        if (msg.message) {
            const preview = msg.message.substring(0, 100).replace(/\n/g, " ");
            console.log(`   - [${msg.fromId?.userId || "Unknown"}] ${preview}...`);
        }
    }

    await client.disconnect();
}

sampleTireChat().catch(console.error);
