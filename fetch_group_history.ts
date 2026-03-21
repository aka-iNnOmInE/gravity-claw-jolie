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
    const results: any = {};
    const targets = ["6313804379", "-1003328326670", "7664605115"];
    
    console.log("Fetching recent dialogs (forced)...");
    const dialogs = await client.getDialogs({ limit: 10 });
    results["_dialogs"] = dialogs.map(d => ({
        title: d.title,
        id: d.id?.toString(),
        unreadCount: d.unreadCount,
        lastMsgText: d.message?.text?.substring(0, 30),
        lastMsgDate: d.message?.date,
        lastMsgOut: d.message?.out
    }));

    for (const tid of targets) {
        try {
            console.log(`Fetching history for ${tid}...`);
            const msgs = await client.getMessages(tid, { limit: 20 });
            results[tid] = msgs.map(m => ({
                id: m.id,
                out: m.out,
                date: m.date,
                text: m.text?.substring(0, 50)
            }));
        } catch (e: any) {
            results[tid] = { error: e.message };
        }
    }
    
    fs.writeFileSync("save/group_debug.json", JSON.stringify(results, null, 2));
    console.log("Results saved to save/group_debug.json");
    await client.disconnect();
}

debug();
