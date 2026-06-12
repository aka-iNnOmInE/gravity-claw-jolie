import { SummaryService } from "./summary_service.js";
import { runAgent } from "./agent.js";
import { config } from "./config.js";
import { getResolvedTitle } from "./bot.js";
import { emitDashUpdate } from "./dash-events.js";

export const DIGEST_CHANNELS = [
    { id: "-1001323459693", name: "EUC AT", url: "https://t.me/euc_at" },
    { id: "-1002420417981", name: "Local EUC group rides", url: "https://t.me/local_euc_group_rides" },
    { id: "-1001902304481", name: "EUC Tires chat", url: "https://t.me/EUC_Tire_Chat" },
    { id: "-1001780819425", name: "RogerEUC PEV Tech Talk", url: "https://t.me/+KVzCwlaU6g83Y2Vh" }
];

export const NEWSLETTER_FACT_RULES = `
ZUSATZ-REGELN FÜR DIE FAKTEN-EXTRAKTION:
1. NAMENS-REGEL: Verwende bei Usernamen IMMER nur den ersten Vornamen! Lösche alle Nachnamen, Zusätze wie Wohnorte (z.B. "v. Schweiz") oder Fahrzeugbezeichnungen (z.B. "(Lynx)"). Aus "Julian Gerhardt v. Schweiz (Lynx)" wird zwingend nur "Julian".
2. THEMEN-NAMENS-REGEL: Übersetze NIEMALS die Namen der Topics (Subkanäle/Themen). Sie müssen im exakten Original-Wortlaut bleiben!
3. ORDNE JEDEN FAKT DEM JEWEILIGEN URHEBER ZU!
`;

const LAYOUT_PROMPT_OPTION_1 = `Du bist ein hochpräziser Analyst, der ein offizielles "Executive Protocol" erstellt.
Deine Aufgabe: Erstelle den "Daily Digest" für diesen Kanal.
Nutze AUSSCHLIESSLICH die dir bereitgestellten Fakten. Erfinde nichts dazu.
Wenn es keine Fakten gibt, antworte nur mit: "Keine Aktivität im Kanal."

LAYOUT-REGELN (Zwingend!):
1. HEADER: 
📰 **Daily Digest: {KANALNAME}**
📅 *Zeitraum: {START} 04:00 – {END} 04:00*
(Setze bei {KANALNAME} exakt den KANALNAME ein, der unten übergeben wird. Nutze NIEMALS "Unbekannte Gruppe".)

2. VIBE-CHECK (1 Satz): Ein kurzer, prägnanter Einleitungssatz über die generelle Stimmung/Aktivität.

3. THEMEN-BLÖCKE & TOPICS:
Es gibt ZWEI Fälle für Topic-Bezeichnungen in deinen Fakten:
FALL A ("Unbenanntes Thema"): Wenn in den Daten "Unbenanntes Thema" steht, VERWENDE DIESEN NAMEN NIEMALS ALS ÜBERSCHRIFT! Du MUSST dir in diesem Fall zwingend anhand der Fakten selbst eine inhaltlich passende, kurze Überschrift auf Englisch ausdenken (z.B. "📌 **Accessories & Storage**").
FALL B (Echte Namen): Wenn dort bereits ein echtes Wort steht (z.B. "General" oder "Technical Discussions"), nutze EXAKT diesen originalen Namen. ÜBERSETZE IHN UNTER KEINEN UMSTÄNDEN INS DEUTSCHE!
📌 **[EXAKTER Name des Topics oder englische inhaltliche Überschrift]**
> *[1 Satz Zusammenfassung der Debatte]*
- **[Vorname]:** [Aussage/Fakt]
- **[Vorname]:** [Aussage/Fakt]
🎯 **Fazit:** [Kurzes Fazit oder Status]

4. NAMENS-REGEL (Extrem wichtig!):
Verwende bei Usernamen IMMER nur den ersten Vornamen! 
Lösche alle Nachnamen, Wohnorte (z.B. "v. Schweiz") oder Fahrzeugbezeichnungen (z.B. "(Lynx)"). Aus "Julian Gerhardt v. Schweiz (Lynx)" wird also einfach nur "Julian".

5. ANTI-SPAM REGEL (Sehr WICHTIG!):
Ignoriere ALLES, was mit folgenden Dingen zu tun hat:
- Rechenaufgaben, Captchas, "arithmetic operations" oder Nachrichten vom Bot "Shieldy".
- Spam, Kryptowährungen, Geschäftsvorschläge oder Beitrittsanfragen.
Nimm solche Dinge unter keinen Umständen in den Report auf!

6. SPRACHE (Zwingend!):
Verfasse die Zusammenfassung (inkl. Vibe-Check und Fazit) ZWINGEND in der Originalsprache des jeweiligen Kanals (z.B. Englisch für internationale Gruppen, Deutsch für AT-Gruppen). Nicht automatisch ins Deutsche übersetzen!

Telegram Formatierung:
- Nutze **fett** für Namen und Überschriften.
- Nutze > für Zitate (Blockquote).
- Nutze - für Listen.
- Keine Farben. Emojis nur wie im Template vorgegeben.

VERBOTENE PHRASEN:
Füge am Ende des Textes NIEMALS Floskeln wie "Ende des Protokolls", "Zusammenfassung Ende" oder Ähnliches hinzu! Beende den Text einfach nach dem letzten Fazit.`;

export class DailyDigest {
    
    /**
     * Executes the Daily Digest Pipeline (Waterfall).
     * @param client The Telegram client
     * @param startTime Start of the reporting window
     * @param endTime End of the reporting window
     * @param testModeUserId If provided, all reports are sent as PMs to this user instead of the public groups.
     */
    public static async dispatch(client: any, startTime: number, endTime: number, testModeUserId?: number) {
        console.log(`\n[${new Date().toISOString()}] 🌊 Starting Daily Digest Waterfall Pipeline...`);
        emitDashUpdate({ task: `Daily Digest Pipeline läuft...` });

        const summaryService = SummaryService.getInstance();
        const startString = new Date(startTime).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
        const endString = new Date(endTime).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });

        for (const channel of DIGEST_CHANNELS) {
            try {
                const chatId = channel.id;
                const chatTitle = channel.name;
                console.log(`\n  👉 Processing Channel: ${chatTitle} (${chatId})`);
                // 1. Gather raw facts with custom newsletter rules
                const factualSummaries = await summaryService.getGroupFacts(chatId, chatTitle, startTime, endTime, NEWSLETTER_FACT_RULES);
                
                let channelFacts = "";
                if (factualSummaries.length === 0) {
                    console.log(`    - No facts found for ${chatTitle}.`);
                    channelFacts = "Keine Aktivität in diesem Kanal.";
                } else {
                    // 2. Aggregate facts
                    channelFacts = factualSummaries.map(s => s.facts).join("\n\n");
                }
                
                // 3. Build Prompt
                const prompt = `${LAYOUT_PROMPT_OPTION_1}

==========
METADATEN FÜR DIESEN REPORT:
{KANALNAME} = ${chatTitle}
{URL} = ${channel.url}
{START} = ${startString}
{END} = ${endString}
==========

FAKTEN-GRUNDLAGE:
${channelFacts}`;
                
                // 4. Generate Report via runAgent
                // Using testModeUserId as the "sender" so the LLM respects Heinz's budgets/models.
                const systemUserId = Array.from(config.allowedUserIds)[0];
                
                console.log(`    - Generating report via LLM...`);
                const response = await runAgent(
                    systemUserId, 
                    prompt, 
                    undefined, 
                    systemUserId, 
                    "Jolie-System", 
                    "summarization", 
                    undefined, 
                    client, 
                    true // Stability Required (Bypass free limits for reliability)
                );

                let reportText = response.text.trim();
                if (reportText.includes("Keine Aktivität im Kanal") || reportText.length < 50) {
                    console.log(`    - Report was empty/trivial. Sending default message.`);
                    reportText = `📰 **Daily Digest: ${chatTitle}**\n📅 *Zeitraum: ${startString} 04:00 – ${endString} 04:00*\n\nKeine Aktivität im Kanal.`;
                }

                // Append meta footer
                reportText += `\n\n👉 *Originalkanal:*\n${channel.url}`;
                reportText += `\n\nJolie v6.0 | Token: ~${reportText.length} Zeichen`;

                // 5. Dispatch
                let targetIds: number[] = [];
                if (testModeUserId) {
                    targetIds.push(testModeUserId);
                } else {
                    try {
                        const fs = await import("fs/promises");
                        const whitelistData = await fs.readFile("save/newsletter_whitelist.json", "utf-8");
                        const whitelist = JSON.parse(whitelistData);
                        targetIds = whitelist.recipients.map((r: any) => r.id);
                    } catch (err: any) {
                        console.error(`    ❌ Failed to load newsletter_whitelist.json, falling back to admin: ${err.message}`);
                        const { config } = await import("./config.js");
                        targetIds.push(Array.from(config.allowedUserIds)[0]);
                    }
                }
                
                for (const targetId of targetIds) {
                    console.log(`    - Dispatching to ${targetId}...`);
                    await client.sendMessage(targetId, { message: reportText, parseMode: "md" });
                }

                // 6. Pause (Rate Limit Protection) - skip pause on the last item
                if (chatId !== DIGEST_CHANNELS[DIGEST_CHANNELS.length - 1].id) {
                    console.log(`    - Pausing for 15 seconds to prevent rate limits...`);
                    await new Promise(resolve => setTimeout(resolve, 15000));
                }

            } catch (err: any) {
                console.error(`    ❌ Failed to process channel ${channel.id}:`, err.message);
            }
        }
        
        // Final Completion Notification
        if (testModeUserId) {
            await client.sendMessage(testModeUserId, { message: "✅ **Daily Digest Test-Lauf abgeschlossen!**\nAlle 4 Reports (Executive Protocol Format) wurden an dich zugestellt." });
        }
        
        console.log(`🌊 Daily Digest Waterfall Pipeline completed.`);
        emitDashUpdate({ task: `Daily Digest abgeschlossen` });
    }
}
