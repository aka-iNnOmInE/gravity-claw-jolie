
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function repro() {
    console.log("🚀 Reproducing Constructor ID mismatch...");
    const session = new StringSession(config.telegramSession);
    const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
        connectionRetries: 5,
    });
    
    await client.connect();
    console.log("✅ Connected.");

    const targetId = 6313804379; // User's private chat
    console.log(`📡 Fetching messages from ${targetId}...`);

    try {
        const msgs = await client.getMessages(targetId as any, { limit: 10 });
        console.log(`✅ Success! Got ${msgs.length} messages.`);
        for (const msg of msgs) {
            console.log(`  - [${msg.id}] Text: ${msg.text?.substring(0, 20)}, Media: ${msg.media?.className}`);
        }
    } catch (err: any) {
        console.error("❌ FAILED with error:");
        console.error(err.message);
        if (err.stack) console.error(err.stack);
    }
    
    await client.disconnect();
}

repro().catch(console.error);
