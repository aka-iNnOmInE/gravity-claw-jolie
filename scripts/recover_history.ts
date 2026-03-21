import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function recoverHistory() {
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
    console.log("✅ Connected to Telegram");

    const chatIds = Array.from(config.allowedChatIds);
    const results: any[] = [];

    for (const chatId of chatIds) {
        console.log(`🔍 Fetching history for ${chatId}...`);
        try {
            const history = await client.getMessages(chatId, {
                limit: 100,
            });
            
            const chat = await client.getEntity(chatId).catch(() => null);
            const title = (chat && "title" in chat) ? (chat as Api.Chat).title : "Unknown";

            console.log(`   Found ${history.length} messages in "${title}"`);
            
            const messages = history.map(m => ({
                chat_title: title,
                user: m.senderId?.toString(),
                text: m.message,
                date: new Date((m as any).date * 1000).toISOString()
            }));

            results.push({ title, messages });
        } catch (err: any) {
            console.error(`❌ Failed for ${chatId}:`, err.message);
        }
    }

    fs.writeFileSync("save/recovered_history.json", JSON.stringify(results, null, 2));
    console.log("💾 Saved recovered history to save/recovered_history.json");

    await client.disconnect();
}

recoverHistory().catch(console.error);
