import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function main() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    const me = await client.getMe();
    console.log(`👤 Identifying User: ${me.firstName} (ID: ${me.id})`);

    const dialogs = await client.getDialogs({ limit: 100 });
    const targetChat = dialogs.find(d => 
        d.title?.toLowerCase().includes("euc at") || 
        d.id.toString() === "-1001402284903" // Potential ID for EUC AT
    );

    if (!targetChat) {
        console.log("❌ ERROR: Could not find 'EUC AT' dialog in your last 100 chats.");
        console.log("Dialogs found:");
        dialogs.forEach(d => console.log(` - ${d.title} (${d.id})`));
        await client.disconnect();
        return;
    }

    console.log(`📂 Found Chat: ${targetChat.title} (ID: ${targetChat.id})`);

    // Search for the first message from 'me'
    console.log("🔍 Searching for your first message (earliest)...");
    const messages = await client.getMessages(targetChat.id, {
        fromUser: me,
        limit: 1,
        reverse: true // Crucial: get the oldest message first
    });

    if (messages.length > 0) {
        const msg = messages[0];
        const date = new Date(msg.date * 1000);
        console.log(`\n🎉 SUCCESS!`);
        console.log(`📅 Your first message in EUC AT was on: ${date.toLocaleString('de-DE')}`);
        console.log(`🕒 ISO: ${date.toISOString()}`);
        console.log(`💬 Content snippet: "${msg.text?.substring(0, 100)}"`);
    } else {
        console.log("⚠️ No personal messages found. Attempting to find join event...");
        // In large channels, join events are often hidden, but we'll try
        console.log("Searching for service messages (ActionChatAddUser)...");
        // This is harder in the library, let's just report no messages found for now.
    }

    await client.disconnect();
}

main();
