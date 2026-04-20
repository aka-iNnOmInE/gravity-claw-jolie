import * as fs from "fs";
import * as path from "path";

const botPath = path.join(process.cwd(), "src", "bot.ts");
let content = fs.readFileSync(botPath, "utf-8");

// Identifiziere die gesamte executeScheduledTask Funktion von Anfang bis Ende
const startMarker = "export async function executeScheduledTask(prompt: string, taskName: string = \"Geplanter Auftrag\") {";
const endMarker = "// End of bot.ts (for identification)"; // Wir brauchen einen eindeutigen Endpunkt oder wir nehmen die letzte Klammer

const startIndex = content.indexOf(startMarker);
if (startIndex === -1) {
    console.error("❌ Konnte executeScheduledTask in bot.ts nicht finden!");
    process.exit(1);
}

// Wir bauen die Funktion komplett neu, um sicher zu sein
const finalFunction = `export async function executeScheduledTask(prompt: string, taskName: string = "Geplanter Auftrag") {
    const primaryUserId = Array.from(config.allowedUserIds)[0];
    if (!primaryUserId) return;

    emitDashUpdate({ task: \`\${taskName} wird ausgeführt...\` });
    
    const isNewsletter = taskName.includes("Newsletter");
    const isPrep = taskName.includes("Vorbereitung");

    if (isPrep) {
        try {
            console.log("  🛡️ [STAGING] Running 24h Gap Recovery to ensure completeness...");
            await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);
            const staged = await NewsletterStager.getInstance().prepare(client);
            
            const heinzId = Array.from(config.allowedUserIds)[0];
            if (heinzId && staged) {
                const metrics = (await import("./chat_logger.js")).getGroupMetrics(24, staged.anchorTime);
                const mandatoryIds = Object.keys(NEWSLETTER_GOVERNANCE.CHANNELS);
                const filteredMetrics = metrics.filter(m => mandatoryIds.includes(m.chat_id.toString()));
                
                let report = \`✅ **Vorbereitung (Staging) abgeschlossen**\\n\\nÜberblick der letzten 24 Stunden:\\n\`;
                filteredMetrics.forEach((m, idx) => {
                    const title = NEWSLETTER_GOVERNANCE.CHANNELS[m.chat_id]?.name || m.chat_title;
                    const activity = (idx === 0 && m.count > 0) ? " (meiste Aktivität)" : "";
                    report += \`- \${title}: \${m.count} Nachrichten\${activity}\\n\`;
                });

                if (staged.summaries.length > 0) {
                    report += \`\\nHauptthemen:\\n\`;
                    staged.summaries.slice(0, 4).forEach(s => {
                        const firstFact = s.facts.split('\\n')[0].replace(/^- /, '').replace(/^[•*]\\s*/, '');
                        report += \`- \${firstFact.split(':')[1]?.trim() || firstFact.slice(0, 80)}...\\n\`;
                    });
                }

                report += \`\\nNächster Schritt: Dispatch um 06:15 Uhr (15 Minuten nach Staging). 🍼✨\`;
                await client.sendMessage(heinzId, { message: report }).catch(() => null);
            }
            return;
        } catch (err: any) {
            console.error("❌ [BOT] Newsletter Preparation failed:", err.message);
            return;
        }
    }

    const newsletterService = NewsletterService.getInstance();
    if (isNewsletter && newsletterService.isAlreadySentToday()) {
        console.log("🔒 [BOT] Newsletter already sent today. Skipping (Sent-Lock active).");
        return;
    }

    let targets = isNewsletter 
        ? newsletterService.getWhitelist().map(r => r.id)
        : Array.from(config.allowedUserIds);

    if (targets.length === 0) return;
    
    let finalPrompt = prompt;

    // 🗞️ [V15.0] Newsletter Sovereign Dispatch Pipeline
    if (isNewsletter) {
        try {
            let factualSummaries: any[] = [];
            const staged = NewsletterStager.getInstance().getStagedData();
            if (staged) {
                console.log("📍 [BOT] Using staged facts.");
                factualSummaries = staged.summaries;
            } else {
                const { SummaryService } = await import("./summary_service.js");
                factualSummaries = await SummaryService.getInstance().generateFactualSummaries(24, undefined, true);
            }
            
            if (factualSummaries.length > 0) {
                const groupedByChat = new Map<string, any[]>();
                let totalFactsCount = 0;
                for (const s of factualSummaries) {
                    if (!groupedByChat.has(s.chatId)) groupedByChat.set(s.chatId, []);
                    groupedByChat.get(s.chatId)!.push(s);
                    totalFactsCount += s.factCount;
                }

                let finalNewsletterText = "";
                const totalCharBudget = 3500;
                const sortedChatIds = Array.from(groupedByChat.keys()).sort((a, b) => {
                    const priorityId = "-1001323459693";
                    if (a === priorityId) return -1;
                    if (b === priorityId) return 1;
                    return 0;
                });

                for (const chatId of sortedChatIds) {
                    const channelSummaries = groupedByChat.get(chatId)!;
                    const channelConfig = NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
                    if (!channelConfig) continue;

                    const channelFactCount = channelSummaries.reduce((sum, s) => sum + s.factCount, 0);
                    const channelFacts = channelSummaries.map(s => s.facts).join("\\n\\n");
                    const charQuota = Math.max(500, Math.floor(totalCharBudget * (channelFactCount / totalFactsCount)));
                    
                    const sectionalPrompt = \`\${NEWSLETTER_GOVERNANCE.STYLIST_PROMPT.replace(/\\[KANAL_NAME\\]/g, channelConfig.name)}\\nPROFIL: \${channelConfig.profile}\\nZIEL-LÄNGE: ca. \${charQuota} Zeichen.\\nFAKTEN:\\n\${channelFacts}\`;

                    const sectionalResponse = await runAgent(targets[0], sectionalPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, isNewsletter);
                    let sectionalText = sectionalResponse.text.trim();
                    sectionalText += \`\\n\\n👉 *Interesse an Details? Schau im Kanal vorbei:* [\${channelConfig.name}](\${channelConfig.link})\`;
                    finalNewsletterText += (finalNewsletterText ? "\\n\\n---\\\n\\n" : "") + sectionalText;
                }

                await client.sendMessage(targets[0], { message: finalNewsletterText, parseMode: "markdown" });
                newsletterService.markAsSent();
                emitDashUpdate({ newsletterSafety: "Bestätigt" });
                return;
            } else {
                finalPrompt = "Puh, heute war es total ruhig in den Kanälen! 😴";
            }
        } catch (err: any) {
            console.warn("  ⚠️ [BOT] Sovereign Pipeline failed:", err.message);
            emitDashUpdate({ newsletterSafety: "Fehlgeschlagen" });
        }
    }

    try {
        const response = await runAgent(targets[0], finalPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, isNewsletter);
        response.speech = undefined; 
        
        for (const target of targets) {
            if (config.monitoredGroupIds.has(target)) continue;
            await sendResponse(target, response, primaryUserId);
        }
        
        if (isNewsletter) {
            newsletterService.markAsSent();
        }
        emitDashUpdate({ newsletterSafety: "Bestätigt" });
    } catch (err) { 
        emitDashUpdate({ newsletterSafety: "Fehlgeschlagen" });
        console.error("❌ Scheduled task failed:", err); 
    }
}
`;

// Wir ersetzen von startIndex bis zum Ende der Datei (da executeScheduledTask die letzte Funktion ist)
const updatedContent = content.substring(0, startIndex) + finalFunction;
fs.writeFileSync(botPath, updatedContent, "utf-8");
console.log("✅ bot.ts erfolgreich repariert und v15.0 finalisiert!");
