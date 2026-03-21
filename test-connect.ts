import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import { config } from "./src/config";

async function test() {
    console.log("🚀 Starting Minimal Connect Test...");
    console.log("API ID:", config.telegramApiId);
    
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );

    try {
        console.log("🔄 Connecting with 10s timeout...");
        await Promise.race([
            client.connect(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 10000))
        ]);
        console.log("✅ Connected successfully!");
        
        const me = await client.getMe();
        console.log("👤 Logged in as:", (me as Api.User).username || (me as Api.User).firstName);
        
        await client.disconnect();
        console.log("👋 Disconnected.");
    } catch (err: any) {
        console.error("❌ Connection failed!");
        console.error("Name:", err.name);
        console.error("Message:", err.message);
        console.error("Stack:", err.stack);
    }
}

test();
