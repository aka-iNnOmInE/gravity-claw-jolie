import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION_STRING || "");
const client = new TelegramClient(session, Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH || "", {
    connectionRetries: 5,
});

async function main() {
    await client.connect();
    const target = "6313804379";
    const msgId = 1534;
    
    console.log(`Downloading message ${msgId} from ${target}...`);
    const msgs = await client.getMessages(target, { ids: [msgId] });
    const msg = msgs[0];
    
    if (msg && msg.media) {
        const buffer = await client.downloadMedia(msg);
        if (buffer) {
            const outPath = path.join(process.cwd(), "save", "user_screenshot.jpg");
            fs.writeFileSync(outPath, buffer);
            console.log(`Screenshot saved to ${outPath}`);
        } else {
            console.log("Failed to download media.");
        }
    } else {
        console.log("Message or media not found.");
    }
    
    await client.disconnect();
}

main();
