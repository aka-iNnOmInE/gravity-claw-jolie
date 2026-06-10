import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { HistoryService } from "../src/history_service.js";
import * as config from "../src/config.js";

async function run() {
    console.log("Starting topic sync...");
    const client = new TelegramClient(new StringSession(config.SESSION_STRING), config.API_ID, config.API_HASH, { connectionRetries: 5 });
    await client.connect();
    console.log("Connected.");
    for (const gid of config.monitoredGroupIds) {
        console.log("Syncing", gid);
        await HistoryService.getInstance().syncTopicNames(client, gid);
    }
    console.log("Done.");
    process.exit(0);
}
run();
