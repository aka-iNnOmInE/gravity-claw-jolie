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

    const logFile = path.join(process.cwd(), "save", "roger_status.txt");
    fs.writeFileSync(logFile, `Diagnostic started at ${new Date().toISOString()}\n`);

    try {
        await client.connect();
        fs.appendFileSync(logFile, "✅ Connected to Telegram\n");

        const targetId = "-1001780819425";
        fs.appendFileSync(logFile, `🔎 Target ID: ${targetId}\n`);

        try {
            const entity = await client.getEntity(targetId);
            fs.appendFileSync(logFile, `✅ Entity resolved: ${(entity as any).title || "Untitled"}\n`);
            
            const messages = await client.getMessages(entity, { limit: 10 });
            fs.appendFileSync(logFile, `📬 Messages found: ${messages.length}\n`);
            
            for (const m of messages) {
                fs.appendFileSync(logFile, `- [${new Date((m as any).date * 1000).toISOString()}] ${m.message?.substring(0, 50)}\n`);
            }
        } catch (e: any) {
            fs.appendFileSync(logFile, `❌ Resolution Error: ${e.message}\n`);
        }

        await client.disconnect();
    } catch (e: any) {
        fs.appendFileSync(logFile, `❌ Connection Error: ${e.message}\n`);
    }
}

checkSpecificGroup().catch(console.error);
