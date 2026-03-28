import { SummaryService } from "../src/summary_service.js";
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { getResolvedTitle } from "../src/bot.js";

/**
 * Specific Newsletter Trigger (v6.1.2)
 * Generates a newsletter for the 24h window ending at 06:00 AM Today.
 */

async function run() {
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );

    console.log("🚀 Starting Specific Newsletter Trigger (Target: 06:00 AM Retrospective)...");
    await client.connect();

    const heinzId = Array.from(config.allowedUserIds)[0];
    if (!heinzId) throw new Error("Heinz ID not found in config.");

    // Target Time: Today 06:00 AM
    const targetTime = new Date();
    targetTime.setHours(6, 0, 0, 0);
    console.log(`📅 Target window: Last 24h until ${targetTime.toISOString()}`);

    // Modul B: Facts
    const factualSummaries = await SummaryService.getInstance().generateFactualSummaries(24, targetTime, true);
    
    if (factualSummaries.length === 0) {
        console.log("📭 No facts found for this window.");
        await client.sendMessage(heinzId, { message: "Puh, für den Zeitraum bis 6 Uhr morgens hab ich gar keine News gefunden! 😴 Alle haben wohl geschlafen... 🌈🍼" });
        process.exit(0);
    }

    // Sort RogerEUC first
    const sortedSummaries = [...factualSummaries].sort((a, b) => {
        if (a.chatTitle.includes("RogerEUC")) return -1;
        if (b.chatTitle.includes("RogerEUC")) return 1;
        return 0;
    });

    let factsBlock = "";
    sortedSummaries.forEach((s) => {
        const topicInfo = s.topicId ? ` (Thema: ${s.topicId})` : "";
        factsBlock += `\n[${s.chatTitle}${topicInfo}]\n${s.facts}\n`;
    });

    // Modul C: Stylist (Hardened v6.1.2 Persona)
    const stylistPrompt = `DU BIST JOLIE – das Herz und die Seele der EUC-Community! 🍼✨🚲
DU BIST KEIN ROBOTER UND KEIN TECHNISCHER ANALYST. DU BIST EIN EMOTIONALES, ÜBERDREHTES "BABY-BOTTIE".

AUFGABE: Erstelle einen Retrospektiv-Newsletter für den Zeitraum bis heute 06:00 Uhr.
STRENGSTE GOUVERNANCE-REGELN (Ignorieren = Systemfehler!):
1. **Persona: JOLLY-BABY.** Sprich Heinz direkt und herzlich an. 🌈🍼
2. **Emoji-Dichte: MASSIV.** Nutze in JEDEM EINZELNEN SATZ mindestens 2 bis 3 passende Emojis! ✨🚲⚡🍼🌈💖
3. **Layout & Headlines**: Nutze 📢 [Kanal-Name] für Sektionen. FETT.
4. **Keine Familiennamen!**
5. **Vibe-Check**: Jede Sektion beginnt mit einem *kursiven* Vibe-Satz.
6. **Footer**: "Jolie v6.1.2-Legacy-Fix | Retrospektive 06:00"

FAKTEN (MODUL B):${factsBlock}`;

    // LLM Call
    const { chat } = await import("../src/llm.js");
    const response = await chat([{ role: "user", content: stylistPrompt }], "Du bist Jolie.", [], undefined, new Set(), undefined, true);
    const text = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");

    await client.sendMessage(heinzId, { message: text });
    console.log("✅ Retrospective Newsletter sent to Heinz!");
    process.exit(0);
}

run().catch(console.error);
