import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";

// Isolated script - NO imports from ../src to avoid session lock issues
async function hardDelivery() {
    const log = (msg: string) => {
        const entry = `[${new Date().toISOString()}] ${msg}\n`;
        fs.appendFileSync("./save/hard_delivery.log", entry);
        console.log(msg);
    };

    log("=== 🚀 Hard Delivery Started ===");

    // 1. Read Env manually
    const env = fs.readFileSync(".env", "utf-8").split("\n").reduce((acc: any, line) => {
        const parts = line.split("=");
        if (parts.length >= 2) {
            const key = parts[0].trim();
            const val = parts.slice(1).join("=").trim().replace(/^"(.*)"$/, '$1'); // Remove quotes if any
            acc[key] = val;
        }
        return acc;
    }, {});

    const botToken = env.TELEGRAM_BOT_TOKEN;
    const openRouterKey = env.OPENROUTER_API_KEY;
    const targetId = "6313804379"; // Heinz Maroschek

    log(`Testing Bot Token: ${botToken?.slice(0, 10)}... Target: ${targetId}`);

    // 2. Read Logs
    const db = new Database("./save/group_logs.sqlite");
    const logs = db.prepare("SELECT chat_title, user_name, text FROM group_logs WHERE timestamp > datetime('now', '-48 hours') ORDER BY timestamp ASC").all();
    log(`Read ${logs.length} logs.`);

    const logText = logs.map((l: any) => `[${l.chat_title}] ${l.user_name}: ${l.text}`).join("\n");

    // 3. Generate Summary
    log("Calling OpenRouter...");
    const llmRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${openRouterKey}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: "anthropic/claude-3-5-haiku",
            messages: [{ role: "user", content: `Erstelle eine Zusammenfassung der Logs: \n${logText}. Heute ist Marcs Geburtstag (20.3.).` }]
        })
    });

    if (!llmRes.ok) throw new Error(`LLM Failed: ${await llmRes.text()}`);
    const llmData: any = await llmRes.json();
    const summary = llmData.choices[0].message.content;
    log("Summary generated.");

    // 4. Send via REST
    log("Sending via Bot API REST...");
    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            chat_id: targetId,
            text: `📋 **Jolie 48h Zusammenfassung (Hard-Delivery)**\n\n${summary}`,
            parse_mode: "Markdown"
        })
    });

    log(`Telegram Response: ${tgRes.status} ${await tgRes.text()}`);
    log("=== ✅ Hard Delivery Finished ===");
    process.exit(0);
}

hardDelivery().catch(e => {
    fs.appendFileSync("./save/hard_delivery.log", `ERROR: ${e.message}\n`);
    console.error(e);
    process.exit(1);
});
