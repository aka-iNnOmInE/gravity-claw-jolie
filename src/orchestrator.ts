import { runAgent, type AgentResponse, type ImageInfo } from "./agent.js";
import { config } from "./config.js";
import { getSystemStatusReport } from "./status_info.js";
import { getSystemHelpText } from "./help_info.js";
import { globalUserSettings } from "./settings.js";
import { emitDashUpdate, dashEvents } from "./dash-events.js";
import { diagnostics } from "./diagnostics.js";
import { logInteraction } from "./logger.js";
import { TelegramClient } from "telegram";
import { activityManager } from "./activity_manager.js";
import { modelScout } from "./model_scout.js";
import { modelsManager } from "./models_manager.js";
import { BudgetExceededError, chat } from "./llm.js";
import * as fs from "fs";
import * as path from "path";
import { searchMemories, deleteMemory, updateMemory } from "./vector_store.js";

let isScouting = false;
let userTaskActive = false;
let userTaskLock: Promise<void> = Promise.resolve();
let userTaskLockResolve: (() => void) | null = null;
let lastBudgetReminder = 0;
export let modelHistory: string[] = [];

export interface InteractionParams {
    chatId: number;
    userId: number;
    userName: number | string;
    text: string;
    source: "telegram" | "web";
    imageInfo?: ImageInfo;
    replyTo?: number;
    client?: TelegramClient; // Passed from bot.ts or web-server.ts to avoid circular deps
}

/**
 * Centrally processes all user interactions from Telegram and the Web Dashboard.
 * Ensures consistent command handling and message synchronization.
 */
export async function processInteraction(params: InteractionParams): Promise<AgentResponse> {
    // 🛡️ Fix #2: Acquire task lock to prevent race conditions with scouting
    userTaskActive = true;
    userTaskLock = new Promise(resolve => { userTaskLockResolve = resolve; });
    const { chatId, userId, userName, text, source, imageInfo, replyTo, client } = params;
    
    // Detect Task Category
    const category = detectTaskCategory(text);
    
    const normalizedText = text.trim().toLowerCase();
    const settings = globalUserSettings[userId] || { ttsEnabled: true, telegramSyncEnabled: false };

    diagnostics.trace("ORCHESTRATOR", "Interaction", `Processing "${text.slice(0, 30)}..." from ${source}`);

    let response: AgentResponse;

    // 1. Handled Internal Commands
    if (normalizedText === "/status" || normalizedText === "status") {
        console.log(`📋 [ORCHESTRATOR] Status requested by ${userId}`);
        emitDashUpdate({ task: "Generiere Statusbericht...", step: 0, max_steps: config.maxAgentIterations });
        const report = await getSystemStatusReport(settings.ttsEnabled);
        console.log(`✅ [ORCHESTRATOR] Status report generated (${report.text.length} chars)`);
        response = { text: report.text, speech: report.speech, modelId: "internal/status" };
    } else if (normalizedText === "/help" || normalizedText === "help") {
        console.log(`❓ [ORCHESTRATOR] Help requested by ${userId}`);
        emitDashUpdate({ task: "Lade Hilfe...", step: 0, max_steps: config.maxAgentIterations });
        const help = getSystemHelpText();
        response = { text: help.text, speech: help.speech, modelId: "internal/help" };
    } else if (normalizedText.startsWith("/search ")) {
        if (!config.allowedUserIds.has(userId)) {
            response = { text: "⛔ Keine Berechtigung.", speech: undefined, modelId: "internal/error" };
        } else {
            let query = text.substring(8).trim();
            let limit = 15; // Neuer Default: 15
            
            // Check for optional limit parameter, e.g. /search -n 30 Andi
            const match = query.match(/^-n\s+(\d+)\s+(.*)/);
            if (match) {
                limit = parseInt(match[1], 10);
                query = match[2];
            }

            const results = await searchMemories(query, limit);
            if (results.length === 0) {
                response = { text: `🔍 Keine Fakten gefunden für: "${query}"`, speech: undefined, modelId: "internal/memory" };
            } else {
                let msg = `🔍 **Gefundene Fakten (Top ${results.length}):**\n\n`;
                results.forEach(r => {
                    msg += `\`[ID: ${r.id}]\` *(Score: ${(r.score * 100).toFixed(1)}%)*\n${r.text}\n\n`;
                });
                msg += `_Tipp: Nutze /forget [ID] zum Löschen oder /correct [ID] [Text] zum Anpassen._`;
                response = { text: msg, speech: undefined, modelId: "internal/memory" };
            }
        }
    } else if (normalizedText.startsWith("/forget ")) {
        if (!config.allowedUserIds.has(userId)) {
            response = { text: "⛔ Keine Berechtigung.", speech: undefined, modelId: "internal/error" };
        } else {
            const id = parseInt(normalizedText.substring(8).trim(), 10);
            if (isNaN(id)) {
                response = { text: "❌ Ungültige ID. Syntax: /forget [ID]", speech: undefined, modelId: "internal/error" };
            } else {
                const deleted = await deleteMemory(id);
                if (deleted) {
                    response = { text: `✅ Fakt \`[ID: ${id}]\` wurde erfolgreich gelöscht.`, speech: undefined, modelId: "internal/memory" };
                } else {
                    response = { text: `⚠️ Fakt \`[ID: ${id}]\` nicht gefunden.`, speech: undefined, modelId: "internal/error" };
                }
            }
        }
    } else if (normalizedText.startsWith("/correct ")) {
        if (!config.allowedUserIds.has(userId)) {
            response = { text: "⛔ Keine Berechtigung.", speech: undefined, modelId: "internal/error" };
        } else {
            const parts = text.substring(9).trim().split(" ");
            const id = parseInt(parts[0], 10);
            const newText = parts.slice(1).join(" ").trim();
            
            if (isNaN(id) || newText.length === 0) {
                response = { text: "❌ Ungültige Syntax. Beispiel: /correct 1234 Neuer Text...", speech: undefined, modelId: "internal/error" };
            } else {
                try {
                    const updated = await updateMemory(id, newText);
                    if (updated) {
                        response = { text: `✅ Fakt \`[ID: ${id}]\` wurde aktualisiert und neu vektorisiert!`, speech: undefined, modelId: "internal/memory" };
                    } else {
                        response = { text: `⚠️ Fakt \`[ID: ${id}]\` nicht gefunden.`, speech: undefined, modelId: "internal/error" };
                    }
                } catch (e: any) {
                    response = { text: `❌ **Kritischer Fehler beim Update:** ${e.message}\nDer alte Fakt wurde aus Sicherheitsgründen NICHT gelöscht oder verändert.`, speech: undefined, modelId: "internal/error" };
                }
            }
        }
    } else {
        // 2. Default to Agent (with category-aware model selection)
        response = await runAgent(chatId, text, imageInfo, userId, String(userName), category, undefined, client);
    }

    // 3. Sync Logic (Mirroring)
    if (settings.telegramSyncEnabled && client && client.connected) {
        if (source === "web") {
            // From Web -> Mirror to Telegram
            await client.sendMessage(userId, { message: text }).catch(() => null);
            await client.sendMessage(userId, { message: response.text }).catch(() => null);
        } else {
            // From Telegram -> Mirror to Dashboard
            emitDashUpdate({ 
                chatMessage: { 
                    role: 'assistant', 
                    text: response.text, 
                    type: 'text',
                    sender: 'Jolie',
                    timestamp: Date.now() 
                } 
            });
        }
    }

    // Always mirror USER message to Dashboard if it came from Telegram (for live view)
    if (source === "telegram") {
        emitDashUpdate({ 
            chatMessage: { 
                role: 'user', 
                text: text || (imageInfo ? "[Bild]" : "[Event]"), 
                type: imageInfo ? 'image' : 'text',
                sender: String(userName),
                timestamp: Date.now() 
            } 
        });
    }

    // 4. Log the interaction
    logInteraction({ userId, userName: String(userName), role: "user", text: text || (imageInfo ? "[Photo]" : "[Event]") });
    logInteraction({ userId, userName: String(userName), role: "assistant", text: response.text, modelId: response.modelId });

    // Update History
    if (!response.modelId.startsWith("internal/")) {
        modelHistory = [response.modelId, ...modelHistory.filter(m => m !== response.modelId)].slice(0, 5);
        emitDashUpdate({ modelHistory });
    }

    userTaskActive = false;
    if (userTaskLockResolve) { userTaskLockResolve(); userTaskLockResolve = null; }

    // ─── 🧠 V11.0: Active Memory Processing (Option A+) ─────────────────────
    // Replaces the old naive "Reflection Phase" with intelligent conflict resolution.
    if (!response.modelId.startsWith("internal/") && category !== "summarization") {
        (async () => {
            try {
                const memMgr = (await import("./memory_manager.js")).MemoryManager.getInstance();
                const result = await memMgr.processInteraction(
                    String(userName),
                    text,
                    response.text
                );

                // If there are CLARIFY questions, send them on BOTH channels
                if (result.clarifications.length > 0) {
                    const clarifyBlock = result.clarifications
                        .map(c => `🤔 ${c.question}`)
                        .join("\n\n");

                    const clarifyMsg = `💭 **Kurze Rückfrage zu meinem Gedächtnis:**\n\n${clarifyBlock}`;
                    
                    // Channel 1: Telegram
                    if (client && client.connected) {
                        const primaryUserId = Array.from(config.allowedUserIds)[0];
                        if (primaryUserId) {
                            await client.sendMessage(primaryUserId, { message: clarifyMsg }).catch(() => null);
                        }
                    }

                    // Channel 2: Dashboard (Live-Chat Widget)
                    emitDashUpdate({ 
                        chatMessage: { 
                            role: 'assistant', 
                            text: clarifyMsg, 
                            type: 'text',
                            sender: 'Jolie (Gedächtnis)',
                            timestamp: Date.now() 
                        } 
                    });
                }

                if (result.added.length > 0 || result.updated.length > 0) {
                    diagnostics.trace("MEMORY", "V11", 
                        `+${result.added.length} /${result.updated.length} -${result.deleted.length} ?${result.clarifications.length}`
                    );
                }
            } catch (err) {
                // Fail silently – memory processing must never break the main flow
                diagnostics.trace("MEMORY", "V11_Error", `${err instanceof Error ? err.message : err}`);
            }
        })().catch(() => {});
    }

    return response;
}


/**
 * Starts the autonomous model scouting loop.
 * Checks for idle status every 15 minutes.
 */
let lastDiscoveryDate = "";

export function startScoutingLoop(client?: TelegramClient) {
    console.log("📡 [SCOUT] Autonomous scouting loop initialized.");
    
    // Check every 5 minutes (Aggressive Nightly or Passive Daytime)
    setInterval(async () => {
        if (userTaskActive) return;
        if (isScouting) return;

        const now = new Date();
        const dateStr = now.toISOString().split('T')[0];
        const hour = now.getHours();
        const minute = now.getMinutes();
        
        // Define Nightly Window: 02:00 - 05:30
        const isNightlyWindow = (hour === 2 || hour === 3 || hour === 4 || (hour === 5 && minute < 30));
        
        // 🌟 Once per day at the start of the nightly window: Discover New Models
        if (isNightlyWindow && lastDiscoveryDate !== dateStr) {
            lastDiscoveryDate = dateStr;
            await modelsManager.discoverNewModels().catch(err => console.error("❌ [SCOUT] Auto-discovery failed:", err));
        }

        // In the nightly window, we scout EVERY 5 minutes.
        // Outside, we only scout IF idle and it's been at least 15 mins (stochastic 1/3 chance)
        if (!isNightlyWindow) {
            if (!activityManager.isIdle()) return;
            if (Math.random() > 0.33) return; // Reduce frequency during daytime
        }

        // 🛡️ Wait for any active user task to finish before scouting
        await userTaskLock;
        if (userTaskActive) return; // Re-check after await

        const candidate = modelsManager.getScoutingCandidate(true); // Free only
        if (candidate) {
            isScouting = true;
            console.log(`📡 [SCOUT] ${isNightlyWindow ? "Nightly" : "Passive"} scouting triggered for ${candidate}...`);
            
            await modelScout.scoutModel(candidate);
            
            isScouting = false;
        }
    }, 5 * 60 * 1000); 

    // Handle QA budget requests from modelScout
    dashEvents.on("qa_budget_required", (data: { modelId: string, category: string }) => {
        if (client) {
            requestBudgetReminder(data.modelId, data.category, client);
        }
    });
}

/**
 * Sends a Telegram notification asking for a budget increase for QA.
 */
export async function requestBudgetReminder(modelId: string, category: string, client?: TelegramClient) {
    if (!client) return;
    const now = Date.now();
    if (now - lastBudgetReminder < 6 * 60 * 60 * 1000) return; // Only once every 6 hours

    const msg = `🔔 **Jolie-Audit: Budget benötigt**\n\n` +
                `Ich habe das Modell **${modelId.split('/').pop()}** in der Kategorie **${category}** getestet. ` +
                `Um die Qualität abschließend zu bewerten, benötige ich kurzzeitig Zugang zum Gold-Standard (Claude 3.5 Sonnet). ` +
                `Deine aktuellen Preis-Limits verhindern dies jedoch.\n\n` +
                `Möchtest du das Limit kurzzeitig anheben, um meine Datenbank zu verfeinern?`;
    
    const primaryUserId = Array.from(config.allowedUserIds)[0] || 0;
    if (primaryUserId) {
        client.sendMessage(primaryUserId, { message: msg }).catch(console.error);
        lastBudgetReminder = now;
    }
}

function detectTaskCategory(text: string): "logic" | "summarization" | "creative" | undefined {
    const t = text.toLowerCase();
    
    // Logic & Analysis
    if (t.includes("code") || t.includes("logik") || t.includes("rechn") || t.includes("analys") || t.includes("fehler") || t.includes("bug") || t.includes("skript")) return "logic";
    
    // Summarization & Extraction
    if (t.includes("zusammenfass") || t.includes("summar") || t.includes("extrakt") || t.includes("kürz") || t.includes("inhalt")) return "summarization";
    
    // Creative & Copywriting
    if (t.includes("schreib") || t.includes("story") || t.includes("texte") || t.includes("kreativ") || t.includes("gedicht") || t.includes("entwurf") || t.includes("verfass")) return "creative";
    
    return undefined;
}
