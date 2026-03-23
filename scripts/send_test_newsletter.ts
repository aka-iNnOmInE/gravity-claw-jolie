import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function sendNewsletter() {
    const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
    const sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
    const client = new TelegramClient(new StringSession(sessionString), config.telegramApiId, config.telegramApiHash, {});
    
    await client.connect();
    
    const newsletterPath = path.join(process.cwd(), "save", "test_newsletter.md");
    if (!fs.existsSync(newsletterPath)) {
        console.error("❌ Newsletter file not found!");
        return;
    }

    const text = fs.readFileSync(newsletterPath, "utf-8");
    const heinzId = Array.from(config.allowedUserIds)[0];

    if (heinzId) {
        console.log(`🚀 Sending newsletter to ${heinzId}...`);
        await client.sendMessage(heinzId, { message: text });
        console.log("✅ Sent!");
    } else {
        console.error("❌ No allowed user ID found to send to.");
    }

    await client.disconnect();
}

sendNewsletter().catch(console.error);
