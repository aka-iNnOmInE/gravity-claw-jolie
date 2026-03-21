import Database from "better-sqlite3";
import { chat } from "../src/llm.js";
import { config } from "../src/config.js";
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import * as fs from "fs";

async function guaranteedSummary() {
    console.log("=== 📋 Jolie Guaranteed Summary (Dual Path) ===");

    const db = new Database("./save/group_logs.sqlite");
    
    // Get last 48h logs
    const logs = db.prepare(`
        SELECT chat_title, user_name, text, timestamp 
        FROM group_logs 
        WHERE timestamp > datetime('now', '-48 hours')
        ORDER BY timestamp ASC
    `).all();

    console.log(`Log count: ${logs.length}`);

    if (logs.length === 0) {
        console.log("No logs found for the last 48h.");
        process.exit(0);
    }

    const logContent = logs.map((l: any) => `[${l.chat_title}] ${l.sender_name || l.user_name}: ${l.message_text || l.text}`).join("\n");

    const prompt = `Du bist Jolie, Heinz' persönliche Assistentin. 
Hier sind die Chat-Logs der letzten 48 Stunden:
${logContent}

Erstelle eine detaillierte Zusammenfassung. Heute ist der 20. März (Marcs Geburtstag).`;

    console.log("Generating summary...");
    const response = await chat([{ role: "user", content: prompt }], "Du bist Jolie.", [], "anthropic/claude-3-5-haiku:beta");
    const summaryText = (response.content[0] as any).text;

    const targetId = 6313804379; // Heinz Maroschek verified ID

    // PATH 1: Bot API (The Bot account)
    console.log("Path 1: Sending via Bot API...");
    try {
        const res = await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: targetId, text: summaryText, parse_mode: "Markdown" })
        });
        console.log(`Bot API response: ${res.status}`);
    } catch (e: any) { console.error(`Bot API failed: ${e.message}`); }

    // PATH 2: Userbot (The User account "Heinz/Jolie")
    console.log("Path 2: Sending via Userbot (MTProto)...");
    const client = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    try {
        await client.connect();
        await client.sendMessage(targetId, { message: summaryText });
        console.log("✅ Summary sent successfully via Userbot!");
    } catch (e: any) { console.error(`Userbot failed: ${e.message}`); }

    process.exit(0);
}

guaranteedSummary();
