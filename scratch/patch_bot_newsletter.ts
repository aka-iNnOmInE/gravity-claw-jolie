import * as fs from "fs";
import * as path from "path";

const botPath = path.join(process.cwd(), "src", "bot.ts");
let content = fs.readFileSync(botPath, "utf-8");

// Identifiziere den alten Newsletter-Block (Modul B + C)
const startMarker = "// 🗞️ Newsletter Modular Pipeline (Modul B + C)";
const endMarker = "// 🛡️ V38 - Smart-Trim";

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
    console.error("❌ Konnte Ankerpunkte in bot.ts nicht finden!");
    process.exit(1);
}

const newBlock = `// 🗞️ [V15.0] Newsletter Sovereign Dispatch Pipeline
    if (isNewsletter) {
        try {
            let factualSummaries: any[] = [];
            const { NewsletterStager } = await import("./newsletter_stager.js");
            const staged = NewsletterStager.getInstance().getStagedData();
            if (staged) {
                console.log("📍 [BOT] Using staged newsletter facts (from 06:00 prep).");
                factualSummaries = staged.summaries;
            } else {
                console.log("⚠️ [BOT] No staged data found. Generating facts on the fly.");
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

                console.log(\`🚀 [BOT] Starting Sovereign Dispatch for \${sortedChatIds.length} channels (\${totalFactsCount} facts)...\`);

                for (const chatId of sortedChatIds) {
                    const channelSummaries = groupedByChat.get(chatId)!;
                    const channelConfig = (global as any).NEWSLETTER_GOVERNANCE?.CHANNELS?.[chatId] || (await import("./newsletter_governance.js")).NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
                    if (!channelConfig) continue;

                    const channelFactCount = channelSummaries.reduce((sum, s) => sum + s.factCount, 0);
                    const channelFacts = channelSummaries.map(s => s.facts).join("\\n\\n");
                    const charQuota = Math.max(500, Math.floor(totalCharBudget * (channelFactCount / totalFactsCount)));
                    
                    const gov = (await import("./newsletter_governance.js")).NEWSLETTER_GOVERNANCE;
                    const sectionalPrompt = \`\${gov.STYLIST_PROMPT.replace(/\\[KANAL_NAME\\]/g, channelConfig.name)}
PROFIL: \${channelConfig.profile}
ZIEL-LÄNGE: ca. \${charQuota} Zeichen.
FAKTEN:
\${channelFacts}\`;

                    const sectionalResponse = await runAgent(targets[0], sectionalPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, isNewsletter);
                    let sectionalText = sectionalResponse.text.trim();
                    sectionalText += \`\\n\\n👉 *Interesse an Details? Schau im Kanal vorbei:* [\${channelConfig.name}](\${channelConfig.link})\`;
                    finalNewsletterText += (finalNewsletterText ? "\\n\\n---\\n\\n" : "") + sectionalText;
                }

                await client.sendMessage(targets[0], { message: finalNewsletterText, parseMode: "markdown" });
                return;
            } else {
                finalPrompt = "Puh, heute war es total ruhig in den Kanälen! 😴 Alle schlafen wohl... 🌈🍼";
            }
        } catch (err: any) {
            console.warn("  ⚠️ [BOT] Sovereign Pipeline failed:", err.message);
        }
    }

    `;

const updatedContent = content.substring(0, startIndex) + newBlock + content.substring(endIndex);
fs.writeFileSync(botPath, updatedContent, "utf-8");
console.log("✅ bot.ts erfolgreich auf v15.0 aktualisiert!");
