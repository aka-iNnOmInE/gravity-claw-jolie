import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { ChroniclerService } from "../src/chronicler_service.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function runHyperBatch() {
    console.log("🚀 Starting Hyper-Batch Trigger (v12.3)...");
    
    let sessionString = config.telegramSession;
    const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
    if (fs.existsSync(SESSION_FILE)) {
        sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
    }
    
    const client = new TelegramClient(new StringSession(sessionString), config.telegramApiId, config.telegramApiHash, {
        connectionRetries: 5,
    });
    
    await client.connect();
    
    const chronicler = ChroniclerService.getInstance();
    const targetChatId = "-1001323459693"; // EUC AT
    
    console.log(`📡 [HYPER] Triggering large batch for ${targetChatId}...`);
    // Since we updated BATCH_SIZE to 1000, calling this 2 times will get ~2000 msgs
    const count1 = await chronicler.runHistoricalBatch(client, targetChatId);
    console.log(`✅ [HYPER] First wave: ${count1} messages.`);
    
    const count2 = await chronicler.runHistoricalBatch(client, targetChatId);
    console.log(`✅ [HYPER] Second wave: ${count2} messages.`);
    
    await client.disconnect();
    console.log("🏁 Hyper-Batch finished.");
}

runHyperBatch().catch(err => console.error("❌ Hyper-Batch failed:", err));
