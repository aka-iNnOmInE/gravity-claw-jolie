import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { config } from './src/config.js';
import * as fs from 'fs';

async function check() {
    const sessionString = fs.readFileSync('./save/session_string.txt', 'utf8').trim();
    const client = new TelegramClient(new StringSession(sessionString), config.telegramApiId, config.telegramApiHash, {});
    await client.connect();
    const msgs = await client.getMessages(6313804379, { limit: 1 });
    if (msgs.length > 0) {
        console.log('LAST_MSG_START: ' + msgs[0].message.substring(0, 200));
    } else {
        console.log('NO_MESSAGES_FOUND');
    }
    await client.disconnect();
}
check();
