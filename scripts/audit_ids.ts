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

    const ids = ["-1001323459693", "-1001288863670", "-1002420417981", "-1001902304481", "-1001780819425"];
    console.log("🔍 Auditing IDs for Name Resolution...");
    for (const id of ids) {
        try {
            const ent = await client.getEntity(id);
            console.log(`✅ ID: ${id} -> "${(ent as any).title || "N/A"}"`);
        } catch (e) {
            console.log(`❌ ID: ${id} -> ERROR: ${e.message}`);
        }
    }
    process.exit(0);
}
run();
