import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function resolveTireChat() {
    console.log("🔍 [RESOLVE] Looking up @EUC_Tire_Chat...");
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    try {
        const entity = await client.getEntity("EUC_Tire_Chat");
        console.log(`\n✅ Found Entity:`);
        console.log(`   - Title: ${(entity as any).title}`);
        console.log(`   - ID: ${entity.id.toString()}`);
        console.log(`   - Type: ${entity.className}`);
        
        if (entity.className === 'Channel') {
            const fullChannel = await client.invoke(new Api.channels.GetFullChannel({ channel: entity }));
            console.log(`\n📌 [TOPICS] Support: ${fullChannel.fullChat.forum ? "YES ✅" : "NO ❌"}`);
        }
    } catch (e) {
        console.error("🔥 Error resolving handle:", e);
    }

    await client.disconnect();
}

resolveTireChat().catch(console.error);
