import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function recover() {
    let sessionString = config.telegramSession;
    const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
    if (fs.existsSync(SESSION_FILE)) {
        sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
    }

    const client = new TelegramClient(
        new StringSession(sessionString),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );

    await client.connect();
    console.log("✅ Connected");

    const targetUser = "6313804379"; // Heinz Maroschek
    console.log(`🔎 Recovering history for: ${targetUser}`);

    try {
        const messages = await client.getMessages(targetUser, { limit: 30 });
        const report = messages.map(m => ({
            id: m.id,
            text: m.message,
            date: new Date((m as any).date * 1000).toISOString()
        }));
        fs.writeFileSync("save/final_verification.json", JSON.stringify(report, null, 2));
        console.log("💾 Saved to save/final_verification.json");
    } catch (e: any) {
        console.error("❌ Error:", e.message);
    }

    await client.disconnect();
}

recover().catch(console.error);
