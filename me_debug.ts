import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION_STRING || "");
const client = new TelegramClient(session, Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH || "", {
    connectionRetries: 5,
});

async function debug() {
    await client.connect();
    const me = await client.getMe();
    
    console.log("Userbot Profile:");
    console.log(`- Username: @${me.username || "NONE"}`);
    console.log(`- First Name: ${me.firstName}`);
    console.log(`- ID: ${me.id}`);
    
    fs.writeFileSync("save/me_debug.json", JSON.stringify(me, null, 2));
    await client.disconnect();
}

debug();
