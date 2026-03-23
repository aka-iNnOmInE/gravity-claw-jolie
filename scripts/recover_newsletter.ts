import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { getChatLoggerDB } from "../src/chat_logger.js";
import { chat } from "../src/llm.js";
import * as fs from "fs";
import * as path from "path";

async function generateOfflineNewsletter() {
    console.log("🚀 [NEWSLETTER RECOVERY] Starting generation...");

    // 1. Fetch Skill Instructions
    const skillPath = path.join(process.cwd(), ".agents", "skills", "telegram_newsletter.md");
    let skillText = "";
    if (fs.existsSync(skillPath)) {
        skillText = fs.readFileSync(skillPath, "utf-8");
        console.log("   ✅ Loaded skill: telegram_newsletter.md");
    } else {
        console.error("   ❌ Skill file not found!");
        return;
    }

    // 2. Fetch Data from DB (Last 24h)
    const db = getChatLoggerDB();
    const metrics = db.prepare(`
        SELECT chat_id, chat_title, COUNT(*) as count
        FROM group_logs
        WHERE timestamp >= datetime('now', '-24 hours')
        GROUP BY chat_id
        ORDER BY count DESC
    `).all() as { chat_id: string; chat_title: string; count: number }[];

    if (metrics.length === 0) {
        console.log("   ℹ️ No messages found in the last 24h. Aborting.");
        return;
    }

    console.log("   📊 Data Overview:");
    let aggregatedData = "### ROHDATEN DER LETZTEN 24 STUNDEN\n\n";

    for (const group of metrics) {
        console.log(`      - ${group.chat_title} (${group.count} msgs)`);
        
        aggregatedData += `==== GRUPPE: ${group.chat_title} ====\n`;
        aggregatedData += `Aktivitätslevel: ${group.count} Nachrichten\n\n`;

        const messages = db.prepare(`
            SELECT user_name, text 
            FROM group_logs
            WHERE chat_id = ? AND timestamp >= datetime('now', '-24 hours')
            ORDER BY timestamp ASC
            LIMIT 250
        `).all(group.chat_id) as { user_name: string; text: string }[];

        for (const msg of messages) {
            const firstName = msg.user_name.split(' ')[0];
            aggregatedData += `[${firstName}]: ${msg.text}\n`;
        }
        aggregatedData += `\n\n`;
    }

    // 3. Early Telegram Connection Check
    let sessionString = config.telegramSession;
    const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
    if (fs.existsSync(SESSION_FILE)) sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();

    const client = new TelegramClient(
        new StringSession(sessionString),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 15 }
    );

    try {
        await client.connect();
        console.log("   ✅ Connected to Telegram EARLY");
    } catch (err: any) {
        console.error("   ❌ Failed to connect to Telegram. Aborting to save LLM credits.");
        return;
    }

    // 4. Check for cached response to avoid unnecessary Opus-Burn
    const CACHE_FILE = path.join(process.cwd(), "save", "tmp_newsletter.txt");
    let responseText = "";

    if (fs.existsSync(CACHE_FILE)) {
        console.log("   ♻️ Found cached newsletter, skipping LLM call...");
        responseText = fs.readFileSync(CACHE_FILE, "utf-8");
    } else {
        const systemPrompt = `Du bist die Redaktion der EUC Dorfzeitung.
Befolge EXAKT die folgenden Instruktionen aus deinem Skill:

${skillText}

Hier sind die Rohdaten der abonnierten Gruppen aus den letzten 24 Stunden. Lese sie aufmerksam durch, filtere den irrelevante Chat-Lärm heraus und erstelle den Newsletter.
Achte darauf, dass du die Ziel-Länge von 2000 Wörtern anpeilst.`;

        console.log("   🧠 Sending structured context to LLM (Model: Opus)...");
        const response = await chat(
            [{ role: "user", content: aggregatedData }],
            systemPrompt,
            [], // no tools needed
            "anthropic/claude-3-opus", // Force Opus for recovery precision
        );

        for (const block of response.content) {
            if (block.type === "text") {
                responseText += block.text;
            }
        }

        fs.writeFileSync(CACHE_FILE, responseText);
        console.log("   ✅ LLM generation successful & cached.");
    }

    // 5. Send via Telegram
    try {
        for (const target of config.newsletterRecipientIds) {
             await client.sendMessage(target, { message: responseText });
             console.log(`   📤 Sent newsletter to ID: ${target}`);
        }
        
        if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE); // Cleanup
        console.log("🎉 [NEWSLETTER RECOVERY] Completed successfully!");

    } catch (err: any) {
        console.error("   ❌ Sending Error:", err.message);
    } finally {
        await client.disconnect();
    }
}

generateOfflineNewsletter();
