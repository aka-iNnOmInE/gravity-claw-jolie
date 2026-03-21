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
    console.log("Connecting...");
    await client.connect();
    console.log("Connected.");
    
    const results: any[] = [];
    try {
        const dialogs = await client.getDialogs({});
        for (const dialog of dialogs) {
            const entity = dialog.entity;
            const name = (entity as any).firstName || (entity as any).title || (entity as any).username || "Unknown";
            const id = (entity as any).id?.toString();
            results.push({ id, name, lastText: dialog.message?.text?.substring(0, 50) });
        }
        fs.writeFileSync("save/dialog_debug.json", JSON.stringify(results, null, 2));
        console.log(`Saved ${results.length} dialogs to save/dialog_debug.json`);
    } catch (e: any) {
        console.error("Error fetching dialogs:", e);
    }
    
    await client.disconnect();
}

debug();
