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
    const target = "6313804379";
    const report: any = { timeline: [] };

    report.timeline.push({ event: "connect", time: new Date().toISOString() });
    
    try {
        const sent = await client.sendMessage(target, { message: "🔄 Bot Synchronisierungs-Test. Bitte ignoriere diese Nachricht." });
        report.sentId = sent.id;
        report.timeline.push({ event: "sent", id: sent.id, time: new Date().toISOString() });

        const msgs = await client.getMessages(target, { limit: 20 });
        report.history = msgs.map(m => ({
            id: m.id,
            out: m.out,
            date: m.date,
            text: m.text?.substring(0, 50)
        }));
        report.timeline.push({ event: "fetched", count: msgs.length, time: new Date().toISOString() });

    } catch (e: any) {
        report.error = e.message;
    }
    
    fs.writeFileSync("save/sync_test_results.json", JSON.stringify(report, null, 2));
    await client.disconnect();
}

debug();
