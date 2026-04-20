import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function main() {
    console.log("Connectiere...");
    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 3 });
    await client.connect();
    
    console.log("Suche in bis zu 2000 Dialogen...");
    const dialogs = await client.getDialogs({ limit: 2000 });
    let found = false;
    for (const d of dialogs) {
        if (!d.isUser) continue;
        const name = (d.title || d.name || "").toLowerCase();
        if (name.includes("tom") || name.includes("himetzberger") || d.entity?.username?.toLowerCase().includes("tom")) {
            console.log(`GEFUNDEN: ${d.name} | Alias: ${d.title} | Username: ${d.entity?.username} | ID: ${d.entity?.id}`);
            found = true;
        }
    }
    
    if (!found) {
        console.log("TOM KOMPLETT NICHT GEFUNDEN IN DIALOGS.");
    }
    await client.disconnect();
}
main();
