import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";

async function run() {
    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    await client.connect();
    const dialogs = await client.getDialogs({});
    console.log("=== DIALOGS ===");
    for (const d of dialogs) {
        console.log(`${d.id} | ${d.title || d.name} | isUser: ${d.isUser}`);
    }
    process.exit(0);
}
run();
