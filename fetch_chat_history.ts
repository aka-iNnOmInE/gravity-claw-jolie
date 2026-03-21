import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION_STRING || "");
const client = new TelegramClient(session, Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH || "", {
    connectionRetries: 5,
});

async function debug() {
    await client.connect();
    
    const targets = ["6313804379", "3328326670"];
    const results: any = {};
    
    for (const tid of targets) {
        try {
            console.log(`Fetching history for ${tid}...`);
            const msgs = await client.getMessages(tid, { limit: 10 });
            results[tid] = msgs.map(m => ({
                id: m.id,
                date: m.date,
                out: m.out,
                from: m.fromId ? JSON.stringify(m.fromId) : "N/A",
                text: m.text
            }));
        } catch (e: any) {
            results[tid] = { error: e.message };
        }
    }
    
    fs.writeFileSync("save/history_debug.json", JSON.stringify(results, null, 2));
    await client.disconnect();
}

debug();
