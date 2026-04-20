import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.ts";
import { ChroniclerService } from "../src/chronicler_service.ts";
import { MigrationService } from "../src/migration_service.ts";


async function main() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    console.log("🚀 [MANUAL] Starting Chronicler Batch for EUC AT...");
    const chatId = "-1001323459693";
    const chronicler = ChroniclerService.getInstance();
    const count = await chronicler.runHistoricalBatch(client, chatId);
    console.log(`✅ [MANUAL] Chronicler processed ${count} messages.`);

    console.log("🚀 [MANUAL] Starting Migration Service Batch for EUC AT...");
    const migration = MigrationService.getInstance();
    const result = await migration.runBatch(chatId);
    console.log(`✅ [MANUAL] Migration added ${result.added} facts.`);

    await client.disconnect();
}

main();
