import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function deepSearch() {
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

    const dialogs = await client.getDialogs({});
    console.log(`📂 Searching across ${dialogs.length} dialogs...`);

    const matches: any[] = [];
    const keywords = ["Rasen", "Sturz", "gefallen", "Gras", "Grip"];

    for (const dialog of dialogs) {
        if (dialog.isGroup || dialog.isChannel) {
            console.log(`🔎 Checking ${dialog.title}...`);
            const messages = await client.getMessages(dialog.id, {
                limit: 200,
            });

            for (const msg of messages) {
                const text = msg.message || "";
                if (keywords.some(k => text.includes(k))) {
                    matches.push({
                        chat: dialog.title,
                        date: new Date((msg as any).date * 1000).toISOString(),
                        text: text
                    });
                }
            }
        }
    }

    fs.writeFileSync("save/search_matches.json", JSON.stringify(matches, null, 2));
    console.log(`💾 Found ${matches.length} matches. Saved to save/search_matches.json`);

    await client.disconnect();
}

deepSearch().catch(console.error);
