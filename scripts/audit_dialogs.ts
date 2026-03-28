import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function run() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );
    await client.connect();

    const dialogs = await client.getDialogs({});
    console.log("🔍 Full Dialog Audit (All EUC/Roger groups):");
    for (const d of dialogs) {
        if (d.title && (d.title.toLowerCase().includes("euc") || d.title.toLowerCase().includes("roger"))) {
            console.log(`✅ ID: ${d.id} -> "${d.title}"`);
        }
    }
    process.exit(0);
}
run();
