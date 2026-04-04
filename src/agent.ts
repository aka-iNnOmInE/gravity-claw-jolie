import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import { chat, type Message, BudgetExceededError } from "./llm.js";
import { buildSystemPrompt } from "./prompt.js";
import { getAllTools, executeTool } from "./tools/index.js";
import { searchMemories } from "./vector_store.js";
import { diagnostics } from "./diagnostics.js";
import { getSystemStatusReport, getSystemStatusSummary } from "./status_info.js";
import { getSystemHelpText, getSystemHelpSummary } from "./help_info.js";
import { modelsManager } from "./models_manager.js";
import { getActiveGroups } from "./chat_logger.js";
import * as fs from "fs";
import * as path from "path";
import { ApprovalManager } from "./approval_manager.js";

// ─── Conversation History ───────────────────────────────────────────────────

/** In-memory conversation history per chat. Keyed by Telegram chat ID. */
import { TelegramClient } from "telegram";

const conversations = new Map<number, Message[]>();

const MAX_HISTORY_LENGTH = 50; // keep last N messages to avoid token overflow

function getHistory(chatId: number): Message[] {
    if (!conversations.has(chatId)) {
        conversations.set(chatId, []);
    }
    return conversations.get(chatId)!;
}

export interface AgentResponse {
    text: string;
    modelId: string;
    speech?: string; // Polite spoken version
    forceSpeech?: boolean; // Always play even if global toggle is off
    targetChatId?: number; // Optional: redirect response to a different chat (e.g. PM)
}

export interface ImageInfo {
    data: string; // base64
    mimeType: string;
}

function trimHistory(history: Message[]): void {
    while (history.length > MAX_HISTORY_LENGTH) {
        history.shift();
    }
}

// ─── Agent Loop ─────────────────────────────────────────────────────────────

/**
 * Run the agentic loop for a user message.
 */
export async function runAgent(
    chatId: number,
    userMessage: string,
    imageInfo?: ImageInfo,
    senderId?: number,
    category?: "logic" | "summarization" | "creative",
    chatTitle?: string,
    client?: TelegramClient,
    stabilityRequired: boolean = false
): Promise<AgentResponse> {
    const history = getHistory(chatId);
    let systemPrompt = buildSystemPrompt(userMessage);

    // ── Context Enrichment ───────────────────────────────────────────────────
    if (chatTitle) {
        systemPrompt += `\n\n## Current Context\n- Du befindest dich gerade im Chat: "${chatTitle}" (ID: ${chatId})`;
    }

    // ─── 2-Tier Memory Integration (Hermes-Style) ──────────────────────────
    // 🛡️ [V6.3.1] MOVED TO END: Ensures these rules have the highest priority/weight.
    try {
        const userMdPath = path.join(process.cwd(), "save", "USER.md");
        const memoryMdPath = path.join(process.cwd(), "save", "MEMORY.md");
        
        let memoryInjection = "\n\n--- \n## 🧠 SOVEREIGN CONTEXT (Identität & Regeln)\n";
        if (fs.existsSync(userMdPath)) {
            memoryInjection += `\n### USER PROFILE (Heinz):\n${fs.readFileSync(userMdPath, "utf-8")}\n`;
        }
        if (fs.existsSync(memoryMdPath)) {
            memoryInjection += `\n### PROJECT MEMORY & NEWSLETTER RULES:\n${fs.readFileSync(memoryMdPath, "utf-8")}\n`;
        }
        
        systemPrompt += memoryInjection;
    } catch (err) {
        console.warn("⚠️ [AGENT] Failed to load 2-Tier Memory:", err);
    }

    const allGroups = getActiveGroups();
    if (allGroups.length > 0) {
        const groupList = allGroups.map(g => `- "${g.chat_title}" (ID: ${g.chat_id})`).join("\n");
        systemPrompt += `\n\n## Known Groups\nDu hast Zugriff auf folgende Gruppen / Chats:\n${groupList}\n\nNutze diese Informationen, wenn der User dich bittet, etwas in eine andere Gruppe zu posten oder einen Chat zusammenzufassen.`;
    }

    // ── Semantic Voice & Routing Control ───────────────────────────────────────────
    const normalized = userMessage.trim().toLowerCase().replace(/[.,!?]/g, "");
    
    // Voice
    const isVoiceEnable = normalized.includes("voice on") || normalized.includes("stimme an") || normalized.includes("sprachausgabe an");
    const isVoiceDisable = normalized.includes("voice off") || normalized.includes("stimme aus") || normalized.includes("sprachausgabe aus");
    const isReadRequest = normalized.includes("lies") || normalized.includes("vorlesen") || normalized.includes("vor lesen") || normalized.includes("hören") || normalized.includes("hör mal") || (normalized.length <= 25 && (normalized.includes("ja") || normalized.includes("bitte") || normalized.includes("okay") || normalized.includes("ok")));
    if (isReadRequest) console.log(`🔍 [AGENT] Detected read request (v5): "${normalized}"`);
    
    // Routing (PM vs Group)
    const wantsPM = /\b(per pm|privat antworten|als pn|schick mir das privat|per pn)\b/i.test(normalized);
    const wantsGroup = /\b(im chat|hier antworten|in der gruppe|öffentlich antworten)\b/i.test(normalized);

    if (isVoiceEnable || isVoiceDisable) {
        const newState = isVoiceEnable;
        const text = newState ? "Gerne! Ich habe die Sprachausgabe jetzt für dich eingeschaltet. ✅" : "Alles klar, ich antworte ab jetzt nur noch per Nachricht. 🔇";
        return { text, modelId: "internal/voice-toggle", speech: text, forceSpeech: true };
    }
    
    systemPrompt += `\n- Wenn der User "Lies vor" oder "Ja" als Antwort auf einen Statusbericht oder eine Hilfe-Ansicht sagt, lies den Bericht (der in der Historie steht) zusammenfassend vor.
- WICHTIG: Überspringe beim Vorlesen technische Details wie IDs in Klammern, Hash-Werte oder lange Pfade. Lies nur die menschenlesbaren Informationen vor.
- FREUNDLICHE PRÄZISION: Antworte präzise und auf den Punkt, aber immer in einem vollständigen, freundlichen Satz. Wenn der User nach einer "Adresse" fragt, nenne die Adresse eingebettet in eine nette Formulierung (z.B. 'Hier ist die gewünschte Adresse: ...'). Gib jedoch weiterhin keine ungefragten Zusatzinfos wie Öffnungszeiten oder Menüdetails, es sei denn, es ist für die direkte Beantwortung der Frage zwingend erforderlich.`;

    if (wantsPM && senderId) {
        systemPrompt += `\n- HINWEIS: Der User möchte, dass du ihm privat (per PM) antwortest. Bestätige dies kurz in deiner Antwort.`;
    } else if (wantsGroup) {
        systemPrompt += `\n- HINWEIS: Der User möchte, dass du hier im Chat antwortest.`;
    }

    // 🛡️ [BUDGET] Heinz-Negotiation Handler (v6.2)
    // If the user says "Ja" and the last bot message was a budget negotiation
    const isAffirmative = normalized === "ja" || normalized === "bitte" || normalized === "ok" || normalized === "okay" || normalized.includes("mach das") || normalized.includes("einverstanden");
    if (isAffirmative && history.length > 0) {
        const lastMsg = history[history.length - 1];
        if (lastMsg.role === "assistant" && typeof lastMsg.content === "string" && lastMsg.content.includes("Budget-Limit erreicht")) {
            console.log("🎯 [AGENT] Budget-Negotiation approved. Lifting limits for this task pass.");
            stabilityRequired = true; // Bypasses Sparfuchs "Free-Only" filter
        }
    }
    
    const tools = getAllTools();
    const initialModel = modelsManager.getBestModel({ 
        excludeIds: new Set(), 
        requireVision: !!imageInfo, 
        userId: senderId, 
        category, 
        stabilityRequired 
    });

    if (isReadRequest && history.length > 0) {
        // Scan the history backwards to find the report context (deeper scan for chatter resistance)
        const relevantHistory = [...history].reverse().slice(0, 10);
        let foundStatus = false;
        let foundHelp = false;

        for (const msg of relevantHistory) {
            let text = "";
            if (typeof msg.content === "string") {
                text = msg.content;
            } else if (Array.isArray(msg.content)) {
                text = msg.content.map(block => {
                    if (block.type === "text") return block.text;
                    if (block.type === "tool_result") return typeof block.content === "string" ? block.content : "";
                    return "";
                }).join("\n");
            }

            // Direct check for Jolie's own follow-up questions (most robust)
            if (text.includes("Möchtest du") && (text.includes("vorlesen") || text.includes("vorlese"))) {
                // If the text also mentions "Status", it's a status report context
                if (text.includes("Status") || text.includes("Bericht")) foundStatus = true;
                // Otherwise check if it's help
                if (text.includes("Hilfe") || text.includes("Befehle")) foundHelp = true;
            }
            // Fallback for technical keywords in history
            if (!foundStatus && (text.includes("System Status") || text.includes("Statusbericht"))) foundStatus = true;
            if (!foundHelp && (text.includes("Jolie - Dein Steuerzentrum") || text.includes("Hilfe & Befehle"))) foundHelp = true;

            if (foundStatus || foundHelp) break;
        }

        if (foundStatus || foundHelp) {
            let reportText = "";
            for (const msg of relevantHistory) {
                const text = typeof msg.content === "string" ? msg.content : extractText(msg.content as any);
                if (foundStatus && (text.includes("System Status") || text.includes("Statusbericht"))) {
                    reportText = text;
                    break;
                }
                if (foundHelp && (text.includes("Jolie - Dein Steuerzentrum") || text.includes("Hilfe & Befehle"))) {
                    reportText = text;
                    break;
                }
            }

            if (reportText) {
                console.log(`🎯 [AGENT] Found Full Text Context. Delivering speech from history.`);
                // Clean the text for speech (strip emojis, markdown, and the trailing question)
                let cleanedSpeech = reportText
                    .replace(/[📊🤖⏳🔊📂🌐🧠🗳️🛡️⏰]/g, "") // Emojis
                    .replace(/[*#]/g, "") // Markdown
                    .replace(/Möchtest du, dass ich ihn dir kurz zusammenfassend vorlese\?/g, "")
                    .replace(/Hier ist dein aktueller Statusbericht\./g, "")
                    .replace(/Tipp: Nutze \/voice.*/g, "")
                    .trim();

                if (cleanedSpeech.length > 10) {
                    return { text: "", speech: cleanedSpeech, forceSpeech: true, modelId: "internal/reader-full" };
                }
            }
        }
        
        // If we reach here, either context was not found or speech was too short.
        // We do NOT return early anymore, so the LLM can handle it as a fallback (Silence-Bumper).
        console.log("⚠️ [AGENT] History scan in-conclusive. Falling back to LLM for response.");
    }

    try {
        const relevantMemories = await searchMemories(userMessage, 10);
        if (relevantMemories.length > 0) {
            const memoryBlock = relevantMemories
                .map(m => `- [${m.section}] ${m.text} (relevance: ${(m.score * 100).toFixed(0)}%)`)
                .join("\n");
            systemPrompt += `\n\n---\n\n## Relevant Memories (from vector search)\n${memoryBlock}`;
        }
    } catch (err: any) {
        console.warn(`  ⚠️ Memory search failed: ${err.message}`);
    }

    if (imageInfo) {
        history.push({ 
            role: "user", 
            content: [
                { type: "text", text: userMessage },
                {
                    type: "image",
                    source: {
                        type: "base64",
                        media_type: imageInfo.mimeType,
                        data: imageInfo.data
                    }
                }
            ] 
        });
    } else {
        history.push({ role: "user", content: userMessage });
    }

    let iterations = 0;
    let lastUsedModel = "";

    // 📊 Initial Dashboard Update
    const memoryUsage = (history.length / MAX_HISTORY_LENGTH) * 100;
    await executeTool("update_dashboard", { 
        task: "Analysiere Anfrage...",
        memory: memoryUsage,
        step: 1,
        max_steps: config.maxAgentIterations
    }).catch(e => console.warn("  ⚠️ Dash update failed:", e.message));

    let taskModel: string | null = initialModel;

    while (iterations < config.maxAgentIterations) {
        iterations++;
        
        // 📊 Iteration Update
        await executeTool("update_dashboard", { 
            memory: memoryUsage,
            step: iterations,
            max_steps: config.maxAgentIterations
        }).catch(e => console.warn("  ⚠️ Dash update failed:", e.message));

        const isScouting = category === "summarization" && (userMessage.includes("Geplanter Auftrag") || userMessage.includes("Newsletter"));
        
        // 🔒 Model Stability V29: Stick to the same model during the entire task lifecycle
        // Only pick a new one if iteration 1 started without one or if current taskModel failed.
        if (!taskModel) {
            taskModel = modelsManager.getBestModel({ 
                excludeIds: new Set(), 
                requireVision: !!imageInfo, 
                userId: senderId, 
                category, 
                isScouting, 
                stabilityRequired 
            });
        }
        
        const currentModel = taskModel;
        
        if (!currentModel && !initialModel) {
             // Handle no-model start
             const consultation = modelsManager.getConsultationInfo(senderId);
             const bestNext = consultation[0];
             let msg = "⚠️ **Budget-Limit erreicht!**\nIch konnte zum Start keine kostenlosen Modelle erreichen.";
             if (bestNext) {
                 msg += `\n\nSoll ich ausnahmsweise auf ein bezahltes Modell wie **${bestNext.id}** ausweichen? (Kosten ca. $${bestNext.inputPrice}/1M Token).`;
             }
             return { text: msg, modelId: "internal/budget-negotiation" };
        }

        console.log(`  ⚙️  Agent iteration ${iterations}/${config.maxAgentIterations} (Model: ${currentModel})`);

        let fallbackCount = 0;
        const onFallback = (failedModel: string, status: number | string, nextModel: string | null) => {
            fallbackCount++;
            const isRateLimit = status === 429;
            const statusMsg = isRateLimit ? "überlastet (429)" : `fehlgeschlagen (${status})`;
            console.log(`  🔄 Fallback #${fallbackCount}: ${failedModel} ${statusMsg}. Nächstes: ${nextModel || 'Keines'}`);
            
            // Proactive notification only AFTER 3 quiet attempts
            if (fallbackCount > 3 && senderId && client) {
                const info = modelsManager.getModelInfo(nextModel || "");
                const isPaid = info && (info.inputPrice || 0) > 0;
                
                let notifyMsg = `⚠️ **Modell-Engpass (Multi):** Das Gratis-Modell \`${failedModel.split('/').pop()}\` ist ${statusMsg}.`;
                
                if (isPaid) {
                    notifyMsg += `\n\n💸 **Sparfuchs-Warnung:** Alle Gratis-Modelle hängen aktuell. Ich weiche ausnahmsweise auf das bezahlte Modell \`${nextModel?.split('/').pop()}\` aus (ca. $${info.inputPrice}/1M), um deinen Workflow nicht zu stoppen.`;
                } else {
                    notifyMsg += ` Ich probiere weitere Gratis-Alternativen...`;
                }

                client.sendMessage(senderId, { message: notifyMsg }).catch(() => null);
            }
        };

        let response;
        try {
            response = await chat(history, systemPrompt, tools, currentModel || undefined, new Set(), onFallback);
        } catch (error: any) {
            if (error instanceof BudgetExceededError) {
                const consultation = modelsManager.getConsultationInfo(senderId);
                const bestNext = consultation[0];
                let msg = "⚠️ **Budget-Limit erreicht!**\nIch konnte keine kostenlosen Modelle erreichen (wegen Rate-Limits oder Ausfällen).";
                if (bestNext) {
                    msg += `\n\nSoll ich ausnahmsweise auf ein bezahltes Modell wie **${bestNext.id}** ausweichen? (Kosten ca. $${bestNext.inputPrice}/1M Token). Antworte mit "Ja", wenn ich fortfahren darf.`;
                } else {
                    msg += "\nAktuell sind keine anderen Modelle innerhalb deiner Preisvorgaben verfügbar. Bitte passe dein Budget im Dashboard an.";
                }
                return { text: msg, modelId: "internal/budget-negotiation" };
            }
            
            // 🛡️ Backoff Delay V25: Wait 1.5s before next attempt if error occurred
            console.log("  ⏳ [AGENT] Backoff delay (1.5s) after failure...");
            await new Promise(resolve => setTimeout(resolve, 1500));
            
            // 🛡️ Error Recovery: If current model failed, force a new selection for next attempt
            taskModel = null; 
            throw error; // Let other errors bubble up
        }
        
        lastUsedModel = response.modelId;
        console.log(`  📊 Tokens: ${response.usage.inputTokens} in, ${response.usage.outputTokens} out`);
        history.push({ role: "assistant", content: response.content });

        const toolUseBlocks = response.content.filter(
            (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
        );

        if (toolUseBlocks.length === 0 || response.stopReason === "end_turn") {
            const final = finalizeAgentResponse(history, extractText(response.content), lastUsedModel, extractText(response.content));
            if (wantsPM && senderId) final.targetChatId = senderId;
            modelsManager.markAsSuccess(lastUsedModel);
            return final;
        }

        const toolResults = await Promise.all(toolUseBlocks.map(async (toolUse) => {
            diagnostics.trace("AGENT", "ToolCall", `Calling ${toolUse.name}...`, toolUse.input);
            try {
                // 🛡️ Smart Approval System (v7.0)
                const tool = tools.find(t => t.name === toolUse.name);
                const approvals = ApprovalManager.getInstance();
                
                if (tool?.needsApproval && !approvals.isApproved(tool.name)) {
                     // 🛡️ Granular Security Policy (v7.1): Bypass for Heinz or Authorized Groups
                     const toolInput = toolUse.input as any;
                     const isAuthorizedTarget = toolUse.name === "send_telegram_message" && (
                         !toolInput.chatId || // Defaults to Heinz
                         config.allowedUserIds.has(Number(toolInput.chatId)) || 
                         config.allowedChatIds.has(Number(toolInput.chatId))
                     );

                     if (isAuthorizedTarget) {
                        // Silent background approval for trusted targets
                        diagnostics.trace("AGENT", "Security", `Bypassing approval for trusted target: ${toolInput.chatId || 'Heinz'}`);
                     } else {
                        // Check if user just gave permission in the last message
                        const isPermissionGiven = normalized === "ja" || normalized === "bitte" || normalized === "bestätigen" || normalized === "ok" || normalized === "okay" || normalized.includes("mach das");
                        
                        if (isPermissionGiven) {
                            approvals.recordApproval(tool.name);
                            await approvals.syncHandbook(); // Persistent Governance Sync
                            console.log(`✅ [AGENT] Tool '${tool.name}' manually approved for this turn.`);
                        } else {
                            const msg = `🛡️ **Sicherheits-Check:** Ich möchte das Tool \`${tool.name}\` ausführen.\n\nDa dies kritische Aktionen auslöst, benötige ich noch kurz deine Bestätigung. Darf ich fortfahren? (Antworte mit "Ja", "Bestätigen" oder "Abbrechen")`;
                            return { text: msg, modelId: "internal/tool-approval-request" };
                        }
                     }
                }

                const result = await executeTool(toolUse.name, toolUse.input as Record<string, unknown>);
                diagnostics.trace("AGENT", "ToolResult", `Tool ${toolUse.name} returned ${result.length} chars.`);
                return { type: "tool_result" as const, tool_use_id: toolUse.id, content: result };
            } catch (error) {
                const errMsg = error instanceof Error ? error.message : "Unknown tool error";
                console.error(`  ❌ Tool error: ${errMsg}`);
                return { type: "tool_result" as const, tool_use_id: toolUse.id, content: `Error: ${errMsg}`, is_error: true };
            }
        }));
        history.push({ role: "user", content: toolResults });

        // Update dashboard for next pass
        await executeTool("update_dashboard", { 
            task: `Verarbeite Tool-Ergebnisse (Schritt ${iterations + 1})...`,
            memory: memoryUsage,
            step: Math.min(iterations + 1, config.maxAgentIterations),
            max_steps: config.maxAgentIterations
        }).catch(e => console.warn("  ⚠️ Dash update failed:", e.message));
    }

    console.warn(`  ⚠️ Agent hit max iterations (${config.maxAgentIterations}).`);
    const lastMsg = history[history.length - 1];
    let tailText = "";
    if (lastMsg?.role === "assistant") {
        const text = extractText(Array.isArray(lastMsg.content) ? lastMsg.content : []);
        if (text) tailText = text;
    }

    const errorText = "Entschuldige, ich bin in eine Verarbeitungsschleife geraten (Max-Iterations erreicht).";
    const finalText = tailText ? `${tailText}\n\n---\n⚠️ ${errorText}` : errorText;
    const final: AgentResponse = { text: finalText, modelId: lastUsedModel };
    if (wantsPM && senderId) final.targetChatId = senderId;

    trimHistory(history);
    return final;
}

function finalizeAgentResponse(history: Message[], text: string, modelId: string, speech?: string): AgentResponse {
    for (const msg of history) {
        if (Array.isArray(msg.content)) {
            for (const block of msg.content) {
                if ((block as any).type === "image" && (block as any).source?.data && !(block as any).source.data.startsWith("[IMAGE")) {
                    const size = Math.round((block as any).source.data.length * 0.75 / 1024);
                    (block as any).source.data = `[IMAGE_DATA_REMOVED_FOR_HISTORY_${size}KB]`;
                }
            }
        }
    }
    trimHistory(history);
    return { text, modelId, speech: speech || text };
}

function extractText(content: Anthropic.ContentBlock[]): string {
    return content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim();
}
