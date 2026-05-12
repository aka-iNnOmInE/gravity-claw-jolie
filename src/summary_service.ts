import { getRecentGroupMessages, getGroupMetrics, GroupMessage } from "./chat_logger.js";
import { chat } from "./llm.js";
import { config } from "./config.js";
import { IdentityService } from "./identity_service.js";
import { getResolvedTitle } from "./bot.js";
import { NEWSLETTER_GOVERNANCE, getSovereignTitle } from "./newsletter_governance.js";

export interface FactualSummary {
    chatId: string;
    chatTitle: string;
    topicId?: string;
    facts: string;
    factCount: number; // [V15.0] Used for dynamic length calculation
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
     * Generates factual summaries for all active groups in the last X hours relative to 'until'.
     */
    public async generateFactualSummaries(hours: number = 24, until?: Date | string, stabilityRequired: boolean = false): Promise<FactualSummary[]> {
        const metrics = getGroupMetrics(hours, until);
        const summaries: FactualSummary[] = [];

        const mandatoryIds = Object.keys(NEWSLETTER_GOVERNANCE.CHANNELS);
        for (const m of metrics) {
            // 🛡️ [V1.1] Singular Truth Whitelist: Ignore anything not in the 4 Pillars
            if (!mandatoryIds.includes(m.chat_id.toString())) continue;

            const messages = getRecentGroupMessages(m.chat_id, hours, until);
            
            // Group by Topic ID
            const topicGroups = new Map<string, GroupMessage[]>();
            for (const msg of messages) {
                const tid = msg.topic_id || "general";
                if (!topicGroups.has(tid)) topicGroups.set(tid, []);
                topicGroups.get(tid)!.push(msg);
            }

            for (const [topicId, topicMsgs] of topicGroups) {
                const transcript = topicMsgs.map(msg => `- [${msg.user_name}]: ${msg.text}`).join("\n");
                
                // 🧠 [V10.1] Identity Hub Sync: Pull deep traits (Location, Roles, Vibe) for every sender
                const uniqueUsers = Array.from(new Set(topicMsgs.map(m => m.user_name)));
                const identityContext = uniqueUsers.map(u => {
                    const p = IdentityService.getInstance().getProfile(u);
                    if (!p) return `- ${u}: Teilnehmer (Keine weiteren Details bekannt)`;
                    return `- ${p.userName}: ${p.roles?.join(', ') || 'Teilnehmer'} | Ort: ${p.location || 'Unbekannt'} | Vibe: ${p.characterVibe || 'Unbekannt'} | Interessen: ${p.interests || 'Allgemein'}`;
                }).join('\n');

                // 🛡️ [V6.2] Enforce Singular Truth: Sanctioned Title Resolution
                const resolvedTitle = getSovereignTitle(m.chat_id.toString()) || getResolvedTitle(m.chat_id) || m.chat_title;
                const systemPrompt = `${NEWSLETTER_GOVERNANCE.ANALYST_PROMPT}

COMMUNITY-GLOSSAR (Abkürzungen):
${NEWSLETTER_GOVERNANCE.GLOSSARY}

IDENTITÄTS-KONTEXT (Nutze diese Mappings für korrekte Attribution):
${identityContext}`;

                const prompt = `Fasse folgende Nachrichten aus der Gruppe "${resolvedTitle}" (Thema: ${topicId}) zusammen.
ORDNE JEDEN FAKT DEM JEWEILIGEN URHEBER ZU (Vorname oder Nickname). 
Vermeide unbedingt Familiennamen!\n\n${transcript}`;

                try {
                    const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], undefined, new Set(), undefined, stabilityRequired);
                    let facts = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");
                    
                    // 🛡️ [V6.2] No-Noise Filter + Sovereign Title Resolver
                    const resolvedTitle = getSovereignTitle(m.chat_id.toString()) || getResolvedTitle(m.chat_id) || m.chat_title;
                    
                    // 🧠 [V4.0] Factual Deduplication: Merge similar lines
                    const factLines = facts.split("\n").map(l => l.trim()).filter(l => l.length > 5);
                    const uniqueFacts = new Set<string>();
                    const finalFacts: string[] = [];
                    
                    for (const line of factLines) {
                        const normalized = line.toLowerCase().replace(/[^a-z0-9]/g, "");
                        let isDuplicate = false;
                        for (const uf of uniqueFacts) {
                            // Basic fuzzy check: if 80% overlap or starts with same info
                            if (normalized.includes(uf) || uf.includes(normalized)) {
                                isDuplicate = true;
                                break;
                            }
                        }
                        if (!isDuplicate) {
                            uniqueFacts.add(normalized);
                            finalFacts.push(line);
                        }
                    }

                    if (finalFacts.length > 0 && !facts.includes("Status: Ruhe")) {

                        // 🏆 [V2.0] Priority Sort & Filter (nach Dedup)
                        // Sortiert P1→P3, entfernt P4-Rauschen (allgemeiner Chat)
                        const getPriority = (line: string): number => {
                            const m = line.match(/^\[P(\d)\]/);
                            return m ? parseInt(m[1]) : 3; // Default: P3 wenn kein Tag
                        };

                        const p4Stripped: string[] = [];
                        const prioritizedFacts = finalFacts
                            .filter(line => {
                                if (/^\[P4\]/.test(line)) {
                                    p4Stripped.push(line);
                                    return false; // Rauschen entfernen
                                }
                                return true;
                            })
                            .sort((a, b) => getPriority(a) - getPriority(b));

                        if (p4Stripped.length > 0) {
                            console.log(`  📊 [SUMMARY] ${p4Stripped.length} P4-Rausch-Einträge gefiltert für ${resolvedTitle}.`);
                        }

                        // Falls nach dem Filter nichts mehr übrig ist → channel gilt als ruhig
                        const factsToPublish = prioritizedFacts.length > 0 ? prioritizedFacts : finalFacts;

                        summaries.push({
                            chatId: m.chat_id,
                            chatTitle: resolvedTitle,
                            topicId: topicId === "general" ? undefined : topicId,
                            facts: factsToPublish.join("\n"),
                            factCount: factsToPublish.length
                        });

                    }
                } catch (err: any) {
                    console.error(`❌ [SUMMARY] Failed for ${m.chat_title}:`, err.message);
                }
            }

            // 🧠 Modul D: Identity Profiling (Target channels only)
            const identityTargetIds = Object.keys(NEWSLETTER_GOVERNANCE.CHANNELS);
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
            const systemPrompt = `${NEWSLETTER_GOVERNANCE.ANALYST_PROMPT}

COMMUNITY-GLOSSAR (Abkürzungen):
${NEWSLETTER_GOVERNANCE.GLOSSARY}

IDENTITÄTS-KONTEXT:
${identityContext}`;
            
            const prompt = `Fasse folgende Nachrichten aus "${chatTitle}" (Topic: ${topicId}) zusammen.
ORDNE JEDEN FAKT DEM JEWEILIGEN URHEBER ZU (Vorname oder Nickname).\n\n${transcript}`;

            try {
                const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], config.model, new Set());
                let facts = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("\n");
                
                // Redaction removed (V32)
                // [V15.0] Count facts for custom summaries as well
                const factCount = facts.split("\n").filter(l => l.trim().length > 5).length;
                
                summaries.push({
                    chatId,
                    chatTitle,
                    topicId: topicId === "general" ? undefined : topicId,
                    facts: facts.trim(),
                    factCount
                });
            } catch (err) { console.error("❌ getGroupFacts failed:", err); }
        }

        return summaries;
    }
}
