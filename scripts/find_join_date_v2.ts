import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import * as fs from "fs";

async function main() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    const me = await client.getMe();
    const dialogs = await client.getDialogs({ limit: 100 });
    const targetChat = dialogs.find(d => 
        d.title?.toLowerCase().includes("euc at") || 
        d.id.toString() === "-1001402284903"
    );

    let output = "";

    if (!targetChat) {
        output = "❌ ERROR: Could not find 'EUC AT' dialog.";
    } else {
        const messages = await client.getMessages(targetChat.id, {
            fromUser: me,
            limit: 1,
            reverse: true
        });

        if (messages.length > 0) {
            const msg = messages[0];
            const date = new Date(msg.date * 1000);
            output = `CHAT: ${targetChat.title}\nID: ${targetChat.id}\nDATE: ${date.toISOString()}\nTEXT: ${msg.text}`;
        } else {
            output = `CHAT: ${targetChat.title}\nID: ${targetChat.id}\nDATE: NOT_FOUND\nTEXT: No messages found from you.`;
        }
    }

    fs.writeFileSync("join_date_result.txt", output);
    await client.disconnect();
}

main();
