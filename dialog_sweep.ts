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
    const results: any = { dialogs: [] };
    
    console.log("Fetching top 50 dialogs...");
    const dialogs = await client.getDialogs({ limit: 50 });
    results.dialogs = dialogs.map(d => ({
        title: d.title,
        id: d.id?.toString(),
        unreadCount: d.unreadCount,
        lastMsg: d.message?.text?.substring(0, 50),
        lastDate: d.message?.date,
        isBot: (d.entity as any).bot
    }));

    fs.writeFileSync("save/full_dialog_debug.json", JSON.stringify(results, null, 2));
    console.log("Saved to save/full_dialog_debug.json");
    await client.disconnect();
}

debug();
