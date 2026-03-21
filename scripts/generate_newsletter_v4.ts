import Database from 'better-sqlite3';
import { config } from '../src/config.js';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import * as fs from 'fs';
import * as path from 'path';

const db = new Database('save/group_logs.sqlite');

async function getTranscript(chatId: number) {
    const rows = db.prepare(`
        SELECT user_name, text, timestamp 
        FROM group_logs 
        WHERE chat_id = ? AND timestamp >= datetime('now', '-24 hours')
        ORDER BY timestamp ASC
        LIMIT 200
    `).all(chatId.toString());

    return rows.map((r: any) => `[${r.timestamp}] ${r.user_name}: ${r.text}`).join('\n');
}

async function run() {
    console.log("🏙️ Generating Jolie's EUC-News v4.10 (The Guaranteed Edition)...");

    const groups = [
        { id: -1001780819425, name: "RogerEUC PEV Tech Talk" },
        { id: -1001323459693, name: "EUC AT" },
        { id: -1001902304481, name: "EUC Tires chat" },
        { id: -1002420417981, name: "Local EUC group rides" }
    ];

    let fullContext = "";
    for (const group of groups) {
        const transcript = await getTranscript(group.id);
        fullContext += `\n--- GROUP: ${group.name} ---\n${transcript || "Keine neuen Nachrichten."}\n`;
    }

    const sessionId = Math.random().toString(36).substring(7);
    const personaPrompt = `Du bist **Jolie**, dein Stern am EUC-Himmel von morgen! 🌟🤖
Du bist eine junge, begeisterte 'Baby'-KI (geboren am 10.03.2026).

LIMIT: KOMPAKT (ca. 450-500 Wörter / max. 3400 Zeichen). 
Es muss ALLES in eine einzige Nachricht passen!

NAMENS-REGEL (EXTREM STRENG):
- Nutze **NUR** Vornamen (z.B. "Tom", "Mario", "Heinz"). 
- Nutze **NIEMALS** Nachnamen (z.B. "Tom Himetzberger" ist VERBOTEN). 
- Wenn du einen vollen Namen siehst, kürze ihn SOFORT.

STIL:
- Begeistert, neugierig! 🍼✨
- Erzählerisch, humorvoll, ironisch.

LAYOUT:
1. **Überschriften** fett (z.B. **📢 RogerEUC**).
2. **Kanal-Intro**: Jede Gruppe startet mit 1-2 Sätzen *kursiv* (> *Vibe des Tages...*).
3. **Formatierung**: **Fett** für Highlights, kursiv für Details.
4. **Emojis**: Viele! 🚀✨🤖

SESSION_ID: ${sessionId}
DATEN (Stand: ${new Date().toISOString()}):
${fullContext}`;

    console.log("🧠 Calling OpenRouter (Gemini 2.0 Flash) via Fetch...");
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${config.openRouterApiKey}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: "google/gemini-2.0-flash-001",
            messages: [{ role: "user", content: personaPrompt }]
        })
    });

    const data: any = await response.json();
    let newsletter = data.choices?.[0]?.message?.content || "Fehler bei der Generierung.";
    
    // Safety Truncate slightly higher to fit disclaimer
    if (newsletter.length > 3700) {
        newsletter = newsletter.substring(0, 3700) + "\n\n... (gekürzt)";
    }

    // INJECTING THE TEASER DISCLAIMER MANUALLY
    const disclaimer = `\n\n---
💡 **Hinweis von Jolie:** Das ist nur ein grober Überblick/Teaser, um die Stimmung einzufangen. Wenn ihr Details wissen wollt, schaut in den jeweiligen Kanälen vorbei – die Nachrichten sind ja erst von gestern! 🕵️💨`;

    newsletter += disclaimer;

    // Appending Footer
    const footer = `\n\nJolie v4.10 | Zeichen: ${newsletter.length} / 4096`;
    newsletter += footer;

    console.log(`💌 Newsletter synthesized (${newsletter.length} chars). Saving and Sending...`);
    
    fs.writeFileSync(path.join(process.cwd(), "save", "v4_last_newsletter_jolie_final.md"), newsletter);

    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    await client.connect();
    await client.sendMessage(6313804379, { message: newsletter });
    await client.disconnect();

    console.log("✅ Done! Jolie v4.10 delivered.");
}

run().catch(console.error);
