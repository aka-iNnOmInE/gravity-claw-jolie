import * as fs from "fs";
import * as path from "path";
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";

async function runDebug() {
    console.log("🚀 [DEBUG] Starting MULTIPART Newsletter Forensics...");
    
    // 1. Connect Telegram
    const client = new TelegramClient(
        new StringSession(process.env.TELEGRAM_SESSION || ""),
        Number(process.env.TELEGRAM_API_ID),
        process.env.TELEGRAM_API_HASH || "",
        { connectionRetries: 5 }
    );
    await client.connect();
    console.log("✅ [DEBUG] Connected to Telegram.");

    // 2. Load Facts
    const STAGE_FILE = path.join(process.cwd(), "save", "newsletter_stage.json");
    if (!fs.existsSync(STAGE_FILE)) {
        console.error("❌ [DEBUG] newsletter_stage.json NOT FOUND!");
        return;
    }
    const stageData = JSON.parse(fs.readFileSync(STAGE_FILE, "utf-8"));
    const factsBlock = stageData.summaries.map((s: any) => {
        let groupName = s.chatTitle;
        if (groupName === "Unknown Group") {
            if (s.chatId === "-1001780819425") groupName = "RogerEUC PEV Tech Talk";
            if (s.chatId === "-1001902304481") groupName = "EUC Tires & Maintenance";
            if (s.chatId === "-1001323459693") groupName = "EUC Austria / EUC.AT";
            if (s.chatId === "-1002420417981") groupName = "Roger Channel (News)";
        }
        return `**📢 ${groupName}**\n${s.facts}`;
    }).join("\n\n");

    // 3. LLM Request
    console.log("🤖 [DEBUG] Requesting LLM styling (gpt-4o-mini)...");
    const systemPrompt = `Du bist Jolie. Nutze die Fakten und schreibe die Dorfzeitung. 
STRENGSTE REGELN:
1. Nutze Vornamen und Nicknames (@Name) für die Attribution.
2. FAMILIENNAMEN sind STRENG VERBOTEN.
3. Jede Gruppe braucht eine eigene Sektion mit Headline **📢 [Kanal-Name]**.
4. Vibe-Check pro Gruppe (kursiv).
5. Emojis! v5.5-Final-MULTIPART. 🍼✨🚀`;

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            model: "openai/gpt-4o-mini",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `FAKTEN:\n${factsBlock}` }
            ]
        })
    });

    const data: any = await response.json();
    const newsletter = data.choices?.[0]?.message?.content;

    if (!newsletter) {
        console.error("❌ [DEBUG] LLM FAILED:", data);
        return;
    }
    console.log("✅ [DEBUG] Newsletter generated. Length:", newsletter.length);

    // 4. Split and Delivery
    const TARGET = "Heinz_local_euc_group_rides"; // Targeted via Username
    console.log(`📤 [DEBUG] Attempting delivery to ${TARGET}...`);
    
    async function sendSplit(msg: string) {
        const MAX_LEN = 3500;
        if (msg.length <= MAX_LEN) {
            await client.sendMessage(TARGET, { message: msg, parseMode: "markdown" });
            return;
        }
        const parts = msg.match(/[\s\S]{1,3500}/g) || [];
        for (let i = 0; i < parts.length; i++) {
            await client.sendMessage(TARGET, { 
                message: `[Teil ${i+1}/${parts.length}]\n\n${parts[i]}`, 
                parseMode: "markdown" 
            });
            await new Promise(r => setTimeout(r, 1000));
        }
    }

    try {
        await sendSplit(newsletter);
        console.log("🏆 [DEBUG] MULTIPART DELIVERY SUCCESSFUL!");
    } catch (e: any) {
        console.error("❌ [DEBUG] DELIVERY FAILED:", e.message);
    }

    await client.disconnect();
}

runDebug().catch(console.error);
