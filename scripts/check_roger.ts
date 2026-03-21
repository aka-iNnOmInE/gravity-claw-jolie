import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function checkSpecificGroup() {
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

    const targetId = "-1001780819425";
    console.log(`🔎 Attempting to resolve entity: ${targetId}`);

    try {
        const entity = await client.getEntity(targetId);
        console.log("✅ Entity found:", (entity as any).title || "No Title");
        
        const messages = await client.getMessages(entity, { limit: 5 });
        console.log(`📬 Found ${messages.length} messages.`);
        messages.forEach(m => {
             console.log(`- [${new Date((m as any).date * 1000).toISOString()}] ${m.message?.substring(0, 50)}`);
        });
    } catch (e: any) {
        console.error("❌ Error resolving entity:", e.message);
    }

    await client.disconnect();
}

checkSpecificGroup().catch(console.error);
