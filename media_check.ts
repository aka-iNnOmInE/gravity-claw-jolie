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
        console.log(`Searching for media in history of ${target}...`);
        const msgs = await client.getMessages(target, { limit: 10 });
        report.history = msgs.map(m => ({
            id: m.id,
            out: m.out,
            date: m.date,
            text: m.text?.substring(0, 50),
            hasMedia: !!m.media,
            mediaType: m.media ? m.media.className : null
        }));
        
    } catch (e: any) {
        report.error = e.message;
    }
    
    fs.writeFileSync("save/media_check_results.json", JSON.stringify(report, null, 2));
    console.log("Results saved to save/media_check_results.json");
    await client.disconnect();
}

debug();
