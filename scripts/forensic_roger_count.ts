import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { config } from '../src/config.js';
import * as fs from 'fs';

async function run() {
    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    await client.connect();
    
    try {
        const chatId = '-1002127264871'; // RogerEUC
        
        // 1. Get MOST RECENT message
        const latest = await client.getMessages(chatId, { limit: 1 });
        const latestId = latest[0].id;
        const latestDate = new Date(latest[0].date * 1000).toISOString();

        // 2. Get message around 2025-01-01
        const dateLimit = new Date('2025-01-01').getTime() / 1000;
        const first2025 = await client.getMessages(chatId, { limit: 1, offsetDate: dateLimit, reverse: true });
        
        if (first2025.length > 0) {
            const firstId = first2025[0].id;
            const count = latestId - firstId;
            console.log(`REAL_AUDIT_RESULT:`);
            console.log(`First Msg ID (2025): ${firstId}`);
            console.log(`Latest Msg ID (Now):  ${latestId}`);
            console.log(`Estimated Volume (2025-Now): ~${count} Messages`);
        } else {
            console.log("Could not find messages for 2025-01-01");
        }

    } catch (e) {
        console.error('Audit failed:', e.message);
    } finally {
        await client.disconnect();
    }
}

run();
