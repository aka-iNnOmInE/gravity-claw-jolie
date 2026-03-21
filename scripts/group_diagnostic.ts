import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function diagnostic() {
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

    const dialogs = await client.getDialogs({});
    console.log(`📊 Found ${dialogs.length} dialogs.`);

    const report = dialogs.map(d => ({
        id: d.id.toString(),
        title: d.title,
        isGroup: d.isGroup,
        isChannel: d.isChannel,
        lastMessageDate: d.message ? new Date((d.message as any).date * 1000).toISOString() : "Unknown"
    }));

    fs.writeFileSync("save/dialog_diagnostic.json", JSON.stringify(report, null, 2));
    console.log("💾 Saved to save/dialog_diagnostic.json");

    await client.disconnect();
}

diagnostic().catch(console.error);
