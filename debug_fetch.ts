import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import dotenv from "dotenv";
dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION_STRING || "");
const client = new TelegramClient(session, Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH || "", {
    connectionRetries: 5,
});

async function debug() {
    console.log("Connecting...");
    await client.connect();
    console.log("Connected.");
    
    // User IDs from .env
    const users = (process.env.ALLOWED_USER_IDS || "").split(",").map(s => s.trim());
    
    for (const targetId of users) {
        if (!targetId || targetId === "123456789") continue;
        console.log(`\n--- Checking User: ${targetId} ---`);
        try {
            const msgs = await client.getMessages(targetId, { limit: 5 });
            console.log(`Found ${msgs.length} messages.`);
            msgs.forEach(m => {
                console.log(`[${m.id}] Date: ${m.date}, Out: ${m.out}, Peer: ${m.peerId ? JSON.stringify(m.peerId) : 'N/A'}, Text: ${m.text?.substring(0, 50)}`);
            });
        } catch (e: any) {
            console.error(`Error for ${targetId}:`, e.message);
        }
    }
    
    await client.disconnect();
    console.log("\nDisconnected.");
}

debug();
