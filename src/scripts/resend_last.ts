import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../config.js";
import fs from "fs";
import path from "path";

async function resend() {
    console.log("🗞️ Attempting to resend the last newsletter from chat.log...");
    
    // 1. Read the last interaction
    const logPath = path.resolve(process.cwd(), "save/chat.log");
    const logContent = fs.readFileSync(logPath, "utf-8");
    const interactions = logContent.split("------------------------").filter(Boolean);
    
    // Find the last newsletter text (should contain v4.11)
    let newsletterText = "";
    for (let i = interactions.length - 1; i >= 0; i--) {
        if (interactions[i].includes("v4.11")) {
            // Extract the Text: [Content] part
            const match = interactions[i].match(/Text: ([\s\S]*)/i);
            if (match) {
                newsletterText = match[1].trim();
                break;
            }
        }
    }

    if (!newsletterText) {
        console.error("❌ Could not find v4.11 content in chat.log!");
        process.exit(1);
    }

    console.log(`✅ Found v4.11 content. Length: ${newsletterText.length} chars.`);
    
    // 2. MTProto Send
    const sessionPath = path.resolve(process.cwd(), "save/session_string.txt");
    const sessionString = fs.readFileSync(sessionPath, "utf-8").trim();
    
    const client = new TelegramClient(new StringSession(sessionString), config.telegramApiId, config.telegramApiHash, {
        connectionRetries: 5,
    });

    await client.connect();
    console.log("✅ MTProto Connected.");

    const HEINZ_ID = 6313804379;
    try {
        console.log(`📤 Sending to ${HEINZ_ID}...`);
        const result = await client.sendMessage(HEINZ_ID, { message: newsletterText });
        console.log(`✨ DONE! Successfully sent. ID: ${result.id}`);
    } catch (err: any) {
        console.error("❌ FAILED to send:", err.message);
        if (err.message.includes("TOO_LONG")) {
            console.log("💡 Suggestion: Truncate message to 4000 chars.");
            const truncated = newsletterText.slice(0, 4000) + "...";
            const result = await client.sendMessage(HEINZ_ID, { message: truncated });
            console.log(`✨ SENT (Truncated). ID: ${result.id}`);
        }
    }
    
    process.exit(0);
}

resend().catch(e => {
    console.error("❌ Failure:", e);
    process.exit(1);
});
