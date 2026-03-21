import Database from "better-sqlite3";
import { chat } from "../src/llm.js";
import { config } from "../src/config.js";
import * as fs from "fs";
import * as path from "path";

async function forceSummary() {
    console.log("=== 📋 Jolie Force Summary (Bot API REST) ===");

    const db = new Database("./save/group_logs.sqlite");
    
    // Get last 48h logs for all groups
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

    // Prepare content for LLM
    const logContent = logs.map((l: any) => `[${l.chat_title}] ${l.sender_name}: ${l.message_text}`).join("\n");

    const prompt = `Du bist Jolie, Heinz' persönliche Assistentin. 
Hier sind die Chat-Logs der letzten 48 Stunden aus verschiedenen Gruppen:
${logContent}

Bitte erstelle eine prägnante, aber umfassende Zusammenfassung der wesentlichen Inhalte, aufgeteilt nach Gruppen. 
Berücksichtige auch, dass heute der 20. März ist (Marc's Geburtstag). Gratuliere Heinz dazu.
Verwende einen freundlichen, professionellen Ton.`;

    console.log("Generating summary via Claude (Haiku)...");
    try {
        const response = await chat([{ role: "user", content: prompt }], "Du bist eine hilfreiche Assistentin.", [], "anthropic/claude-3-5-haiku:beta");
        const text = (response.content[0] as any).text;

        console.log("Summary generated. Sending via Bot API REST...");
        const targetId = Array.from(config.allowedUserIds)[0];
        
        const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                chat_id: targetId,
                text: text,
                parse_mode: "Markdown"
            })
        });

        if (res.ok) {
            console.log("✅ Summary sent successfully via Bot API REST!");
        } else {
            console.error(`❌ Failed to send: ${res.status} ${await res.text()}`);
        }
    } catch (err: any) {
        console.error(`❌ Summary generation/delivery failed: ${err.message}`);
    }

    process.exit(0);
}

forceSummary();
