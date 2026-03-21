import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function recover() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );

    await client.connect();
    
    // Heinz's Private Chat ID: 6313804379
    const targetChatId = 6313804379;
    
    const messages = await client.getMessages(targetChatId, { limit: 30 });
    const results = messages.map(m => ({
        id: m.id,
        text: m.text,
        date: m.date ? new Date(m.date * 1000).toISOString() : null
    }));

    fs.writeFileSync("save/final_verification.json", JSON.stringify(results, null, 2));
    console.log(`✅ Recovered ${results.length} messages.`);
    await client.disconnect();
}

recover();
