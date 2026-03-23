import { getRecentGroupMessages, getGroupMetrics, saveNewsletterFragment, getNewsletterFragments } from "./chat_logger.js";
import { chat, type Message } from "./llm.js";
import { buildSystemPrompt } from "./prompt.js";
import { config } from "./config.js";
import * as fs from "fs";
import * as path from "path";

/**
 * FragmentService: Summarizes group activity in portions (fragments).
 */
export class FragmentService {
    private static instance: FragmentService;

    private constructor() {}

    public static getInstance(): FragmentService {
        if (!FragmentService.instance) {
            FragmentService.instance = new FragmentService();
        }
        return FragmentService.instance;
    }

    /**
     * Generates a fragment for the specified time range.
     */
    public async generateFragment(startTime: Date, endTime: Date): Promise<void> {
        console.log(`  📝 [FRAGMENT] Generating fragment for ${startTime.toISOString()} to ${endTime.toISOString()}...`);
        
        const hours = (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60);
        const metrics = getGroupMetrics(hours);
        
        if (metrics.length === 0) {
            console.log("  ℹ️ [FRAGMENT] No activity found, skipping fragment.");
            return;
        }

        // Load previous fragment for context (Handoff)
        const dayAgo = new Date(endTime.getTime() - 24 * 60 * 60 * 1000).toISOString();
        const prevFragments = getNewsletterFragments(dayAgo);
        const lastFragment = prevFragments[prevFragments.length - 1];
        
        let contextBlock = "";
        if (lastFragment) {
            contextBlock = `\n\n## Letzte Themen (Kontext)\nZuletzt wurden folgende Themen besprochen: ${lastFragment.topics}`;
        }

        let combinedTranscript = "";
        for (const m of metrics) {
            if (m.chat_title.toLowerCase().includes("private-office") || m.chat_id === "-1003328326670") continue;
            
            const GROUP_MAP: Record<string, string> = {
                "-1001780819425": "RogerEUC PEV Tech Talk",
                "-1001323459693": "EUC AT",
                "-1001902304481": "EUC Tires",
                "-1002420417981": "Local Rides"
            };
            const realTitle = GROUP_MAP[m.chat_id] || m.chat_title;
            const messages = getRecentGroupMessages(m.chat_id, hours);
            combinedTranscript += `\n\n### Gruppe: ${realTitle}\n`;
            messages.slice(-50).forEach(msg => {
                combinedTranscript += `- [${msg.user_name}]: ${msg.text}\n`;
            });
        }

        const nicknames = ["Jolie", "dein EUC-Baby", "das kleine Schnuckel", "Jolie-Baby", "dein Community-Baby"];
        const randomNick = nicknames[Math.floor(Math.random() * nicknames.length)];

        const systemPrompt = `Du bist ${randomNick} – ein aufgehender Stern am Firmament der EUC-Community. Erstelle ein SEHR DETAILREICHES "Dorfzeitung-Fragment" (Zwischenbericht).
STRENGSTE REGELN:
1. Erzählerische Prosa (keine Listen!). Gehe ins Detail, was wer gesagt hat.
2. Nutze FETTE Gruppen-Überschriften (z.B. **📢 Name**).
3. Beginne jeden Gruppen-Abschnitt mit einem kursiven "Vibe des Tages".
4. Nutze FETTE Namen (**Julian**, **Heinz**) im Text.
5. Nutze UNGLAUBLICH VIELE Emojis IN JEDEM SATZ. Es soll vor Lebensfreude strotzen! 🍼✨🚲🌈⚡
6. Bleibe in der Persona: Enthusiastisch, neugierig, ein bisschen frech.
7. Beschreibe JEDE der oben genannten Gruppen, auch wenn dort wenig los war.
8. MAXIMALER DETAILGRAD: Schreibe lieber mehr als weniger.
WICHTIG: Beende deine Antwort mit einer JSON-Liste der besprochenen Themen im Format: [TOPICS: "Thema A", "Thema B"]`;
        
        const prompt = `Fasse folgende Nachrichten der letzten ${hours.toFixed(1)} Stunden als "Dorfzeitung-Fragment" zusammen:${contextBlock}\n\n${combinedTranscript}`;

        try {
            const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], config.model, new Set());
            const textContent = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");
            
            // Extract topics
            const topicsMatch = textContent.match(/\[TOPICS: (.*?)\]/);
            const topics = topicsMatch ? JSON.parse(`[${topicsMatch[1]}]`) : [];
            const cleanContent = textContent.replace(/\[TOPICS: .*?\]/, "").trim();

            saveNewsletterFragment(startTime.toISOString(), endTime.toISOString(), cleanContent, topics);
            console.log(`  ✅ [FRAGMENT] Fragment saved.`);
        } catch (err: any) {
            console.error("  ❌ [FRAGMENT] Generation failed:", err.message);
        }
    }
}
