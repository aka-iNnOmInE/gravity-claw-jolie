import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

async function main() {
    console.log("Connect..");
    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 3 });
    await client.connect();
    
    const me = await client.getMe();
    console.log("LOGGED IN AS:", me.username, (me as any).phone, me.id, me.firstName);
    
    await client.disconnect();
}
main();
