import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { config } from '../src/config.js';
import * as fs from 'fs';

async function run() {
    console.log("-----------------------------------------");
    console.log("   ROGER-EUC PERFORMANCE AUDIT V1.0      ");
    console.log("-----------------------------------------\n");

    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    await client.connect();
    
    try {
        const atId = '-1001323459693';
        const targetTitle = "RogerEUC PEV Tech Talk";

        console.log(`🔍 Searching for "${targetTitle}" in your dialogs...`);
        const dialogs = await client.getDialogs({});
        const rogerDialog = dialogs.find(d => d.title === targetTitle || (d.entity as any).username === "RogerEUC");

        if (!rogerDialog) {
            throw new Error(`Kanal mit dem Titel "${targetTitle}" nicht in deiner Dialog-Liste gefunden! Ist der Bot Mitglied?`);
        }

        const rogerEntity = rogerDialog.entity;
        const rogerId = rogerEntity.id.toString();
        console.log(`✅ Found RogerEUC. ID: ${rogerId}`);

        // 1. Audit Roger
        const rLatest = await client.getMessages(rogerEntity, { limit: 1 });
        const date2025 = new Date('2025-01-01').getTime() / 1000;
        const rFirst2025 = await client.getMessages(rogerEntity, { limit: 1, offsetDate: date2025, reverse: true });

        const rVolume = rLatest[0].id - rFirst2025[0].id;
        const days = (new Date().getTime() - new Date('2025-01-01').getTime()) / (1000 * 60 * 60 * 24);
        const rRate = (rVolume / days).toFixed(1);

        // 2. Audit AT (Common Baseline)
        const atLatest = await client.getMessages(atId, { limit: 1 });
        const atFirst2025 = await client.getMessages(atId, { limit: 1, offsetDate: date2025, reverse: true });
        const atVolume = atLatest[0].id - atFirst2025[0].id;
        const atRate = (atVolume / days).toFixed(1);

        console.log(`KANAL: RogerEUC PEV Tech Talk`);
        console.log(` - Nachrichten seit 01.01.2025: ~${rVolume}`);
        console.log(` - Durchschnitt pro Tag:        ${rRate}`);
        console.log(`-----------------------------------------`);
        console.log(`KANAL: EUC AT (Referenz)`);
        console.log(` - Nachrichten seit 01.01.2025: ~${atVolume}`);
        console.log(` - Durchschnitt pro Tag:        ${atRate}`);
        console.log(`-----------------------------------------`);
        
        const factor = (parseFloat(rRate) / parseFloat(atRate)).toFixed(1);
        console.log(`\nERGEBNIS: RogerEUC ist ${factor}x aktiver als EUC AT.`);
        
        if (parseFloat(factor) >= 3) {
            console.log("✅ DEINE VERMUTUNG WAR KORREKT!");
        } else {
            console.log("⚠️ Die Rate ist niedriger als vermutet, aber dennoch beachtlich.");
        }

    } catch (e: any) {
        console.error('Audit fehlgeschlagen:', e.message);
    } finally {
        await client.disconnect();
    }
}

run();
