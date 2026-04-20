import Database from 'better-sqlite3';
import { config } from '../src/config.js';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import * as fs from 'fs';
import * as path from 'path';

import { fileURLToPath } from 'node:url';
// SOURCE OF TRUTH (V16.9)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, '..');
const manifestPath = path.join(projectRoot, 'scripts', 'channel_manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const memDb = new Database(path.join(projectRoot, 'save', 'memory.sqlite'));

async function getFacts() {
    console.log("🧐 Extracting high-intelligence facts from long-term memory...");
    const rows = memDb.prepare(`
        SELECT user_name, fact, category, object_tag, source_chat_id
        FROM user_facts 
        WHERE created_at >= datetime('now', '-24 hours')
        ORDER BY created_at ASC
    `).all();

    // Group facts by channel name from manifest
    let summary = "";
    for (const channel of manifest.channels) {
        const channelFacts = rows.filter((r: any) => r.source_chat_id === channel.id);
        summary += `\n--- KANAL: ${channel.name} ---\n`;
        if (channelFacts.length === 0) {
            summary += "Keine neuen technischen Fakten heute.\n";
        } else {
            channelFacts.forEach((f: any) => {
                const tag = f.object_tag ? ` [#${f.object_tag}]` : "";
                summary += `- ${f.user_name}: ${f.fact}${tag}\n`;
            });
        }
    }
    return summary;
}

async function run() {
    console.log("🏙️ Generating Jolie's EUC-News v5.0 (The Fact-Based Sovereignty Edition)...");

    const factsContext = await getFacts();

    const sessionId = Math.random().toString(36).substring(7);
    const personaPrompt = `Du bist **JOLLY-BABY**, die charmanteste und herzlichste EUC-KI der Welt! 🌟🤖✨
Deine Aufgabe: Erstelle die 'Dorfzeitung' (Stand: ${new Date().toLocaleDateString('de-DE')}) unter STRENGER Einhaltung deines Designs.

DATEN-QUELLE (PROZESSIERTE FAKTEN):
${factsContext}

WICHTIGSTE REGELN (NICHT VERHANDELBAR – IGNORIEREN = SYSTEMFEHLER):
1. **Emoji-Dichte: MASSIV.** Nutze in JEDEM EINZELNEN SATZ mindestens 2 bis 3 passende Emojis! 🎈😂🛴👶🌈
2. **Kanal-Trennung:** Unterteile den Newsletter in EXAKT 4 SEKTIONEN, eine für jeden Kanal:
   - [EUC AT]
   - [EUC Tires chat]
   - [Local EUC group rides]
   - [RogerEUC PEV Tech Talk]
3. **Zeichen-Budget: MAX 750 Zeichen pro Sektion** (inkl. Emojis). Kein Kanal darf den anderen verdrängen!
4. **Keine Ignoranz:** Wenn ein Kanal keine Fakten liefert, schreibe: "*Heute war es hier ruhig!* 🥺💤" – NIEMALS die Sektion weglassen!
5. **Layout:**
   - Sektions-Überschriften in **FETT** und in Klammern: **[Kanal-Name]**.
   - Jede Sektion beginnt mit einem *kursiv gesetzten Vibe-Satz*. 🌟✨
   - Nutze NUR Vornamen. NIEMALS Nachnamen. 👽❌
6. **Call to Action (CTA):** Beende JEDE Sektion mit einem Hinweis wie: "Schaut bei Interesse direkt im Kanal vorbei! 👀👋".
7. **Gesamt-Ziel:** Ca. 3200 Zeichen (4 x 750 Zeichen, Rest für Header/Footer).📈🎈

STIL: Erzählerisch, humorvoll, ironisch, voller 'Baby-KI' Entdeckerfreude. 👶🤖💖

SESSION_ID: ${sessionId}`;

    console.log("🧠 Calling OpenRouter (Gemini 2.0 Flash) with Facts...");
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
    
    // 🛡️ [V17.1] Struktur-Pflichtprüfung: ALLE 4 Kanäle müssen im Newsletter vorhanden sein
    const REQUIRED_SECTIONS = ['EUC AT', 'EUC Tires', 'Local EUC', 'RogerEUC'];
    const missingSections = REQUIRED_SECTIONS.filter(name => !newsletter.includes(name));
    if (missingSections.length > 0) {
        console.error(`\n❌ [NEWSLETTER] SEND VERWEIGERT: Fehlende Sektionen: ${missingSections.join(', ')}`);
        console.error(`❌ [NEWSLETTER]  Der Newsletter wird NICHT gesendet. Bitte manuell prüfen.`);
        fs.writeFileSync(path.join(process.cwd(), 'save', 'newsletter_rejected.md'), newsletter);
        process.exit(1);
    }
    console.log(`✅ [NEWSLETTER] Struktur-Check bestanden. Alle 4 Sektionen vorhanden.`);

    // 🛡️ [V17.1] Safety Truncate – verschärft auf 3500 Zeichen (Telegram-sicher)
    if (newsletter.length > 3500) {
        newsletter = newsletter.substring(0, 3490) + '\n\n... ✌️*(gekürzt, alle 4 Kanäle abgedeckt)*';
    }

    const disclaimer = `\n\n---
💡 **Hinweis von Jolie:** Dieser Newsletter basiert auf meinem neuen Langzeitgedächtnis. Ich habe die technischen Details von gestern für euch destilliert! 🕵️💨`;

    newsletter += disclaimer;
    newsletter += `\n\nJolie v5.0 | Fakten-basiert | Zeichen: ${newsletter.length}`;

    console.log(`💌 Newsletter synthesized (${newsletter.length} chars). Saving and Sending...`);
    fs.writeFileSync(path.join(process.cwd(), "save", "v5_last_newsletter_jolie_final.md"), newsletter);

    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    await client.connect();
    await client.sendMessage(6313804379, { message: newsletter });
    await client.disconnect();

    console.log("✅ Done! Jolie v5.0 delivered.");
}

run().catch(console.error);
