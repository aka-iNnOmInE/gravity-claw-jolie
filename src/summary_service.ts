import { getRecentGroupMessages, getGroupMetrics, GroupMessage } from "./chat_logger.js";
import { chat } from "./llm.js";
import { config } from "./config.js";
import { IdentityService } from "./identity_service.js";

export interface FactualSummary {
    chatId: string;
    chatTitle: string;
    topicId?: string;
    facts: string;
}

/**
 * Modul B: Factual Summarizer.
 * Extracts raw facts from group messages without persona or emojis.
 */
export class SummaryService {
    private static instance: SummaryService;

    private constructor() {}

    public static getInstance(): SummaryService {
        if (!SummaryService.instance) {
            SummaryService.instance = new SummaryService();
        }
        return SummaryService.instance;
    }

    /**
     * Generates factual summaries for all active groups in the last X hours.
     */
    public async generateFactualSummaries(hours: number = 24): Promise<FactualSummary[]> {
        const metrics = getGroupMetrics(hours);
        const summaries: FactualSummary[] = [];

        for (const m of metrics) {
            // Skip private office or other excluded groups if needed
            if (m.chat_title.toLowerCase().includes("private-office") || m.chat_id === "-1003328326670") continue;

            const messages = getRecentGroupMessages(m.chat_id, hours);
            
            // Group by Topic ID
            const topicGroups = new Map<string, GroupMessage[]>();
            for (const msg of messages) {
                const tid = msg.topic_id || "general";
                if (!topicGroups.has(tid)) topicGroups.set(tid, []);
                topicGroups.get(tid)!.push(msg);
            }

            for (const [topicId, topicMsgs] of topicGroups) {
                const transcript = topicMsgs.map(msg => `- [${msg.user_name}]: ${msg.text}`).join("\n");
                
                // 🧠 [V10.0] Fetch roles and profiles for users in this transcript
                const uniqueUsers = Array.from(new Set(topicMsgs.map(m => m.user_name)));
                const identities = uniqueUsers.map(u => IdentityService.getInstance().getProfile(u)).filter(p => !!p);
                const identityContext = identities.map(p => `- ${p!.userName}: ${p!.roles?.join(', ') || 'Teilnehmer'} (${p!.location || 'Unbekannt'})`).join('\n');

                const systemPrompt = `Du bist ein präziser Fakten-Analyst. Deine Aufgabe ist es, Nachrichten aus einer Telegram-Gruppe sachlich zusammenzufassen.
DATENSCHUTZ & IDENTITÄT (V10.0):
1. **KEINE VORNAMEN** (z.B. Julian, Daniel, Heinz, Mario sind STRENG VERBOTEN).
2. Nutze stattdessen Nachnamen oder die **ROLLE** der Person (siehe Identitäts-Kontext).
3. Beispiel: Statt "Julian sagt..." schreibe "Der Tires-Chat-Owner berichtet..." oder "Nutzer Gerhardt berichtet...".
4. KEINE Emojis, KEINE Persona. Reiner Sachtext in Bulletpoints.
5. Wenn keine relevanten News vorhanden sind, schreibe: "Status: Ruhe."

IDENTITÄTS-KONTEXT:
${identityContext}`;

                const prompt = `Fasse folgende Nachrichten aus der Gruppe "${m.chat_title}" (Thema: ${topicId}) zusammen.
ORDNE FAKTEN STRENG DIESER GRUPPE ZU. 
Nutze die bereitgestellten Rollen zur Identifikation ohne Vornamen!\n\n${transcript}`;

                try {
                    const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], config.model, new Set());
                    let facts = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");
                    
                    // 🛡️ Fail-Safe: Hardcoded Redaction of first names
                    const blockedNames = [/Julian/gi, /Daniel/gi, /Heinz/gi, /Alexandra/gi, /Ali/gi, /Nicole/gi, /Dominik/gi, /Mario/gi, /Gabriel/gi, /Patrick/gi];
                    blockedNames.forEach(re => {
                        if (re.test(facts)) {
                            console.warn(`  ⚠️ [SUMMARY] Privacy filter triggered for: ${re.source}`);
                            facts = facts.replace(re, "EUC-Nutzer");
                        }
                    });

                    summaries.push({
                        chatId: m.chat_id,
                        chatTitle: m.chat_title,
                        topicId: topicId === "general" ? undefined : topicId,
                        facts: facts.trim()
                    });
                } catch (err: any) {
                    console.error(`❌ [SUMMARY] Failed for ${m.chat_title}:`, err.message);
                }
            }

            // 🧠 Modul D: Identity Profiling (Target channels only: EUC AT & Local Rides)
            const identityTargetIds = ["-1001323459693", "-1002420417981"];
            if (identityTargetIds.includes(m.chat_id.toString())) {
                const userMessages = new Map<string, string[]>();
                for (const msg of messages) {
                    if (!userMessages.has(msg.user_name)) userMessages.set(msg.user_name, []);
                    userMessages.get(msg.user_name)!.push(msg.text);
                }

                for (const [userName, msgs] of userMessages) {
                    if (msgs.length >= 2) {
                        await IdentityService.getInstance().analyzeUserVibe(userName, msgs);
                    }
                }
            }
        }

        return summaries;
    }

    /**
     * Generates factual summaries for a specific group in a custom time range.
     */
    public async getGroupFacts(chatId: string, chatTitle: string, startTime: number, endTime: number): Promise<FactualSummary[]> {
        const { getGroupMessagesForRange } = await import("./chat_logger.js");
        const messages = getGroupMessagesForRange(chatId, startTime, endTime);
        
        if (messages.length === 0) return [];

        const summaries: FactualSummary[] = [];
        
        // Group by Topic ID
        const topicGroups = new Map<string, any[]>();
        for (const msg of messages) {
            const tid = (msg as any).topic_id || "general";
            if (!topicGroups.has(tid)) topicGroups.set(tid, []);
            topicGroups.get(tid)!.push(msg);
        }

        for (const [topicId, topicMsgs] of topicGroups) {
            // 🧠 [V10.0] Identity Context
            const uniqueUsers = Array.from(new Set(topicMsgs.map(m => m.user_name)));
            const identities = uniqueUsers.map(u => IdentityService.getInstance().getProfile(u)).filter(p => !!p);
            const identityContext = identities.map(p => `- ${p!.userName}: ${p!.roles?.join(', ') || 'Teilnehmer'} (${p!.location || 'Unbekannt'})`).join('\n');

            const transcript = topicMsgs.map(msg => `- [${msg.user_name}]: ${msg.text}`).join("\n");
            const systemPrompt = `Du bist ein präziser Fakten-Analyst (Modul B). 
            STRENGSTES VORNAMEN-VERBOT! Nutze Rollen oder Nachnamen vom Identitäts-Kontext.
            IDENTITÄTS-KONTEXT:\n${identityContext}`;
            
            const prompt = `Fasse folgende Nachrichten aus "${chatTitle}" (Topic: ${topicId}) zusammen. Sachlich, Bulletpoints.
            ORDNE FAKTEN STRENG DIESER GRUPPE ZU!\n\n${transcript}`;

            try {
                const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], config.model, new Set());
                let facts = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");
                
                // Redaction filter
                const blockedNames = [/Julian/gi, /Daniel/gi, /Heinz/gi, /Alexandra/gi, /Mario/gi, /Gabriel/gi, /Patrick/gi];
                blockedNames.forEach(re => { facts = facts.replace(re, "Teilnehmer"); });

                summaries.push({
                    chatId,
                    chatTitle,
                    topicId: topicId === "general" ? undefined : topicId,
                    facts: facts.trim()
                });
            } catch (err) { console.error("❌ getGroupFacts failed:", err); }
        }

        return summaries;
    }
}
