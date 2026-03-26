import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import input from "input";
import { NewMessage, NewMessageEvent } from "telegram/events/index.js";
import { config } from "./config.js";
import { transcribeAudio, generateAudio } from "./llm.js";
import { getTaskById, type ScheduledTask } from "./scheduler.js";
import { NewsletterStager } from "./newsletter_stager.js";
import { runAgent, type AgentResponse, type ImageInfo } from "./agent.js";
import { logInteraction } from "./logger.js";
import { diagnostics } from "./diagnostics.js";
import { VoIPManager } from "./voip-manager.js";
import { emitDashUpdate } from "./dash-events.js";
import { globalUserSettings, saveSettings } from "./settings.js";
import { processInteraction } from "./orchestrator.js";
import { MaintenanceManager } from "./maintenance_manager.js";
import { logGroupMessage, isMessageLogged } from "./chat_logger.js";
import { HistoryService } from "./history_service.js";
import { SummaryService } from "./summary_service.js";
import { IdentityService } from "./identity_service.js";
import { ChroniclerService } from "./chronicler_service.js";
import { VisualIdentityService } from "./visual_identity_service.js";
import { ConsistencyChecker } from "./consistency_checker.js";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import cron from "node-cron";

// ─── Client Session ──────────────────────────────────────────────────────────

let sessionString = config.telegramSession;
const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
if (fs.existsSync(SESSION_FILE)) {
    sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
}

const session = new StringSession(sessionString);

// MTProto Userbot Client (The ONLY identity: Jolie)
export const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
    connectionRetries: 15,
    autoReconnect: true,
    floodSleepThreshold: 60,
    deviceModel: "Jolie Userbot V2",
});

// ─── Bot State ───────────────────────────────────────────────────────────────
let isLoggingEnabled = false; // 🔇 Mute during login
export const canLog = () => isLoggingEnabled;
let lastHeartbeat = Date.now();
let isWatchdogRestarting = false;
let cachedMe: Api.User | null = null;
const STARTUP_TIME = Math.floor(Date.now() / 1000); // 🛡️ Silent Start
const handledMessages: Set<string> = new Set();
const interactionBuffers = new Map<number, { events: NewMessageEvent[]; timer: NodeJS.Timeout | null }>();
const chatLocks = new Map<number, Promise<void>>();
let lastLatencyMs: number = -1; // 📡 MTProto Ping Monitor

// 🛡️ Fix #1: Prevent memory leak by pruning handledMessages every 10 minutes
const MAX_HANDLED_MESSAGES = 500;
setInterval(() => {
    if (handledMessages.size > MAX_HANDLED_MESSAGES) {
        const excess = handledMessages.size - MAX_HANDLED_MESSAGES;
        const iterator = handledMessages.values();
        for (let i = 0; i < excess; i++) {
            handledMessages.delete(iterator.next().value!);
        }
        console.log(`🧹 [BOT] Pruned ${excess} old message IDs from dedup cache.`);
    }
}, 10 * 60 * 1000);


// 🛡️ Global Error Handlers
process.on("uncaughtException", (err) => {
    console.error("🔥 CRITICAL: Uncaught Exception:", err);
});
process.on("unhandledRejection", (reason, promise) => {
    console.error("🔥 CRITICAL: Unhandled Rejection at:", promise, "reason:", reason);
});

// 💓 Heartbeat Logger
setInterval(() => {
    if (isLoggingEnabled) {
        console.log(`💓 [BOT] Heartbeat: ${new Date().toLocaleTimeString()} | Memory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`);
    }
}, 30000);

function debugLog(context: string, message: string) {
    console.log(`[${context}] ${message}`);
}

export async function startClient(): Promise<void> {
    console.log("  🚀 [START] Jolie is waking up...");

    // 2. Connection & Interactive Login
    try {
        isLoggingEnabled = false; // Ensure silent mode
        // Setup Event Handlers BEFORE start() to capture all initial sync updates
        client.addEventHandler(async (update: any) => {
            try {
                lastHeartbeat = Date.now();
                const type = update?.className || update?.constructor?.name || "Upd";
                // console.log(`🔄 [MTPROTO] Incoming: ${type}`);
                
                let msg: any = null;
                if (type === "UpdateNewMessage" || type === "UpdateNewChannelMessage") {
                    msg = update.message;
                } else if (type === "UpdateShortMessage" || type === "UpdateShortChatMessage") {
                    msg = update;
                    msg.text = update.message;
                    msg.senderId = update.userId || update.fromId;
                    msg.chatId = update.chatId || update.userId;
                    msg.peerId = update.chatId || update.userId;
                    msg.getSender = async () => client.getEntity(msg.senderId).catch(() => null);
                    msg.getChat = async () => client.getEntity(msg.chatId).catch(() => null);
                }

                if (msg) {
                    await handleNewMessage({ message: msg } as any);
                }
            } catch (e: any) {
                console.error("❌ MTProto Event Error:", e.message);
            }
        });

        await client.start({
            phoneNumber: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("Authentication required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER YOUR PHONE NUMBER (+49...): ");
            },
            password: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("2FA required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER YOUR 2FA PASSWORD: ");
            },
            phoneCode: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("Code required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER THE CODE FROM TELEGRAM: ");
            },
            onError: (err) => {
                console.error(`❌ Login Error: ${err.message}`);
            },
        });

        const me = await client.getMe() as Api.User;
        isLoggingEnabled = true; // 🔊 Unmute logs after success
        console.log(`\n  ✅ LOGIN SUCCESSFUL! All systems GO.`);
        console.log(`  👤 Identified as: ${me.firstName} (ID: ${me.id})\n`);

        console.log("  🔄 Syncing dialogs to start update stream...");
        await client.getDialogs({});

        // 🛡️ Phase 0: Protocol Shield (Ref: #v2.0007)
        // Defensiver Monkey-Patch gegen "Access Violation" (Stories/Giveaways)
        const internalClient = (client as any);
        if (internalClient._handleUpdate) {
            const oldHandler = internalClient._handleUpdate.bind(internalClient);
            internalClient._handleUpdate = (update: any) => {
                const type = update?.className || "Unknown";
                if (type.includes("Story") || type.includes("Stories") || type === "UpdateServiceNotification") {
                    return; 
                }
                return oldHandler(update);
            };
        }

        // 🛡️ Phase 14: Super-Watchdog (V5.6)
        // Detects not just disconnects, but also "Silent Polling Gaps"
        setInterval(async () => {
            const now = Date.now();
            const heartbeatAge = (now - lastHeartbeat) / 1000;

            if (!client.connected) {
                console.warn(`📡 [WATCHDOG] Client disconnected. Attempting reconnect...`);
                await client.connect().catch(e => console.error("❌ [WATCHDOG] Reconnect failed:", e.message));
            } else if (heartbeatAge > 300) { // 5 Minutes without ANY event
                console.warn(`🚨 [WATCHDOG] NO PULSE DETECTED (Last event: ${Math.round(heartbeatAge)}s ago). Forcing socket reset...`);
                try {
                    await client.disconnect();
                    await client.connect();
                    lastHeartbeat = Date.now(); // Reset to prevent loop
                    console.log(`✅ [WATCHDOG] Socket reset successful. Polling restored.`);
                } catch (e: any) {
                    console.error("❌ [WATCHDOG] Pulse recovery failed:", e.message);
                }
            }
        }, 60000); // Check every minute

        // 📡 Proaktiver Test für Heinz
        const heinzId = 6313804379;
        await client.sendMessage(heinzId, { message: "📡 **Jolie ist nun vollständig synchronisiert!** Ich bin bereit für deine Sprachnachricht." }).catch(() => null);

    } catch (err: any) {
        console.error("❌ Connection Critical Error:", err.message);
    }

    // 3. Resolve Channel Titles for Dashboard
    const resolvedChannels: { id: number; title: string; status: string }[] = [];
    for (const id of config.allowedChatIds) {
        try {
            const entity = await client.getEntity(id).catch(() => null);
            let title = `ID: ${id}`;
            let isGroup = false;

            if (entity) {
                if ("title" in entity) {
                    title = (entity as Api.Chat).title || title;
                    isGroup = true;
                } else if ("firstName" in entity) {
                    title = (entity as Api.User).firstName || title;
                }
            }

            // 🏷️ Name Substitutions for clarity
            if (title === "iNnOmInE") title = "Jolie (Haupt-Instanz)";
            
            resolvedChannels.push({ 
                id, 
                title, 
                status: isGroup ? "Aktiv" : "Online" 
            });
        } catch (e) {
            resolvedChannels.push({ id, title: `ID: ${id}`, status: "Offline" });
        }
    }

    // 4. Start Maintenance Manager
    MaintenanceManager.getInstance().start(client, undefined, resolvedChannels);

    // 🗞️ Reliability V18: Flag-Trigger Watchdog
    setInterval(async () => {
        const flagPath = "save/trigger_newsletter.flag";
        if (fs.existsSync(flagPath)) {
            console.log("📍 [WATCHDOG] Trigger detected. Starting Pipeline...");
            try {
                fs.unlinkSync(flagPath);
                await executeScheduledTask("Vorbereitung (Newsletter)", "Vorbereitung (Newsletter)");
                await executeScheduledTask("Newsletter", "Newsletter");
            } catch (e: any) { console.error("❌ [WATCHDOG] Failed:", e.message); }
        }
    }, 5000);

    // 🛡️ Phase 10: Autonomous Gap Detection (Auto-CatchUp)
    // Run in background to not block bot availability
    HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds).catch(err => {
        console.error("❌ [BOT] Gap Recovery failed:", err.message);
    });

    // 📜 Modul E: Chronicler Backfill Registration (Targeted)
    await ChroniclerService.getInstance().registerJob("-1001323459693", "EUC AT", "2024-05-01T00:00:00Z");
    await ChroniclerService.getInstance().registerJob("-1002420417981", "Local EUC group rides", "2024-10-01T00:00:00Z");

    // 🧠 Phase F: Knowledge Audit (Consistency)
    ConsistencyChecker.getInstance().performAudit();

    // 🛠️ Schedule: Maintenance Cycle (Every 4 hours)
    // Runs at 00:00, 04:00, 08:00, etc. for background health only.
    cron.schedule('0 */4 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🕒 Scheduled Maintenance Cycle Starting...`);
        
        // 🔄 Step 1: Gap Recovery (Forward)
        await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);
        
        // 📜 Step 2: Chronicler (Backfill 1 week package for EACH job)
        const targetIds = ["-1001323459693", "-1002420417981"];
        for (const id of targetIds) {
            await ChroniclerService.getInstance().runHistoricalBatch(client as any, id);
        }

        // 🧠 Step 3: Knowledge Audit
        await ConsistencyChecker.getInstance().performAudit();
    });

    // 🗞️ Schedule: Newsletter Pipeline (Daily)
    // Phase 1: Preparation (Staging) - 06:00 AM
    cron.schedule('0 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🗞️ Newsletter Pipeline: Stage 1 (Preparation) starting...`);
        await executeScheduledTask("Vorbereitung (Newsletter)");
    });

    // Phase 2: Delivery (Dispatch) - 06:15 AM
    cron.schedule('15 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🗞️ Newsletter Pipeline: Stage 2 (Delivery) starting...`);
        await executeScheduledTask("Newsletter");
    });

    // Phase 3: Missed Task Monitor (Safety Net) - 06:30 AM
    cron.schedule('30 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🛡️ Newsletter Monitor: Checking for missed delivery...`);
        try {
            const logPath = path.join(process.cwd(), "save", "chat.log");
            if (fs.existsSync(logPath)) {
                const content = fs.readFileSync(logPath, "utf-8");
                const lastChunk = content.slice(-10000); // Check last 10KB
                
                if (!lastChunk.includes("Dorfzeitung")) {
                    console.warn("⚠️ [MONITOR] No newsletter detected in recent logs. Attempting emergency dispatch!");
                    await executeScheduledTask("Newsletter (Emergency Retry)");
                } else {
                    console.log("✅ [MONITOR] Newsletter delivery confirmed in logs.");
                }
            }
        } catch (err: any) {
            console.error("❌ [MONITOR] Safety check failed:", err.message);
        }
    });

    const primaryUser = Array.from(config.allowedUserIds)[0];
    if (primaryUser) {
        await client.sendMessage(primaryUser, { message: "🛸 Jolie ist nun vollständig synchronisiert und online." }).catch(err => {
            console.error("❌ Failed to send startup message:", err.message);
        });
    }

    console.log("  ✨ [READY] Jolie is online.");
    // VoIPManager.getInstance().setClient(client);
}

async function handleNewMessage(event: NewMessageEvent) {
    const message = event.message;
    const peer = message.peerId as any;
    const chatId = Number(message.chatId || peer?.userId || peer?.chatId || peer?.channelId || 0);
    const userId = Number(message.senderId || (message.fromId as any)?.userId || 0);

    if (isNaN(chatId) || chatId === 0) {
        console.warn(`[BOT] Invalid chatId from event:`, message.peerId);
        return;
    }

    // 🕵️ Passive Monitoring (Real-time logging for Newsletter)
    if (config.monitoredGroupIds.has(chatId)) {
        const chat = await message.getChat();
        const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title : "Unknown Group";
        const sender = await message.getSender();
        const senderName = (sender && "username" in (sender as any) && (sender as any).username) 
            ? `@${(sender as any).username}` 
            : (sender && "firstName" in (sender as any)) ? (sender as any).firstName : "User";
        const msgId = message.id;

        if (!isMessageLogged(chatId, msgId)) {
            const replyTo = message.replyTo as Api.MessageReplyHeader;
            const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;
            logGroupMessage(chatId, chatTitle, senderName, message.text || "[Media/Other]", undefined, msgId, topicId);

            // 📸 v8.0: Visual Identity Detection (Photo + Caption with Names)
            if (message.photo && message.text && VisualIdentityService.getInstance().isIdentityCaption(message.text)) {
                (async () => {
                    const buffer = await client.downloadMedia(message) as Buffer;
                    if (buffer) {
                        const analysis = await VisualIdentityService.getInstance().analyzeVisualIdentity(buffer, message.text);
                        const heinzId = Array.from(config.allowedUserIds)[0];
                        if (heinzId) {
                            await client.sendMessage(heinzId, { message: analysis });
                        }
                    }
                })().catch(err => console.error("❌ Visual Identity Hook failed:", err.message));
            }
        }
    }

    // 🕵️ Full Inbound Audit (Debugging Firewall & Voice)
    const auditMsg = `[${new Date().toISOString()}] 💬 Inbound: User=${userId}, Chat=${chatId}, Media=${message.media?.className || "None"}, Text="${message.text?.slice(0, 30)}..."\n`;
    fs.appendFileSync(path.join(process.cwd(), "save", "inbound_audit.log"), auditMsg);

    // 🛡️ EMERGENCY FIREWALL: Only respond if User IS allowed AND Chat IS allowed
    if (!config.allowedUserIds.has(userId)) {
        return;
    }
    if (chatId !== userId && !config.allowedChatIds.has(chatId)) {
        const firewallLog = `🛡️ [BOT] Firewall: BLOCKING authorized user ${userId} in UNAUTHORIZED chat ${chatId}\n`;
        fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), firewallLog);
        return;
    }
    
    let buffer = interactionBuffers.get(chatId) || { events: [], timer: null };
    interactionBuffers.set(chatId, buffer);
    buffer.events.push(event);

    if (buffer.timer) clearTimeout(buffer.timer);
    buffer.timer = setTimeout(() => {
        interactionBuffers.delete(chatId);
        const previousLock = chatLocks.get(chatId) || Promise.resolve();
        
        // 🛡️ Fix #4: Added interaction buffer increase (1500ms) and lock safety timeout
        const lockPromise = (async () => {
            try {
                // Wait for the previous interaction to finish, but with a safety cap
                const timeoutPromise = new Promise((_, reject) => 
                    setTimeout(() => reject(new Error("Chat lock timeout (60s)")), 60000)
                );
                
                await Promise.race([previousLock, timeoutPromise]);
                await processMergedInteraction(chatId, buffer.events);
                
                for (const ev of buffer.events) {
                    handledMessages.add(`${ev.message.chatId || ev.message.peerId}_${ev.message.id}`);
                }
            } catch (err: any) { 
                console.error(`❌ Chat ${chatId} error:`, err.message); 
            }
        })();
        
        chatLocks.set(chatId, lockPromise);
    }, 1500);
}

async function processMergedInteraction(chatId: number, events: NewMessageEvent[]) {
    const firstEvent = events[0];
    const userId = Number(firstEvent.message.senderId);
    const sender = await firstEvent.message.getSender() as Api.User;
    const userName = sender?.firstName || "User";

    let combinedText = "";
    let photoMsg: any = null;
    let voiceMsg: any = null;
    let type: 'text' | 'voice' | 'image' = 'text';

    for (const e of events) {
        if (e.message.text) combinedText += (combinedText ? "\n" : "") + e.message.text;
        if (e.message.media) {
            const logMsg = `🔍 [BOT] Media detected: ${e.message.media.className}\n`;
            fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), logMsg);
            
            if (e.message.media.className === "MessageMediaDocument") {
                const doc = (e.message.media as any).document as Api.Document;
                const attrs = doc?.attributes?.map((a: any) => a.className) || [];
                const attrLog = `🔍 [BOT] Doc Mime: ${doc?.mimeType}, Attrs: ${JSON.stringify(attrs)}\n`;
                fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), attrLog);
            }
        }
        
        const isDocument = e.message.media?.className === "MessageMediaDocument";
        const hasVoiceAttr = (e.message.media as any)?.document?.attributes?.some((a: any) => 
            (a.className === "DocumentAttributeVideo" && (a as any).roundMessage) || 
            (a.className === "DocumentAttributeAudio" && (a as any).voice)
        );
        const isVoice = (e.message as any).voice || (isDocument && hasVoiceAttr);

        if (isVoice) { 
            fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), "🎯 [BOT] Voice message identified!\n");
            voiceMsg = e.message; 
            type = 'voice'; 
        }
    }

    if (voiceMsg) {
        await handleVoiceMessage(voiceMsg, chatId, userId, userName);
    } else {
        await processIncomingMessage(chatId, userId, userName, combinedText, photoMsg, events[events.length - 1]);
    }
}

async function processIncomingMessage(chatId: number, userId: number, userName: string, text: string, photoMsg: any, lastEvent: NewMessageEvent) {
    emitDashUpdate({ task: `Verarbeite Nachricht von ${userName}...` });

    let imageInfo: ImageInfo | undefined;
    if (photoMsg) {
        const buffer = await client.downloadMedia(photoMsg) as Buffer;
        if (buffer) imageInfo = { data: buffer.toString("base64"), mimeType: "image/jpeg" };
    }

    const chat = await lastEvent.message.getChat();
    const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title : undefined;

    try {
        const response = await processInteraction({
            chatId,
            userId,
            userName,
            text: text || "",
            source: "telegram",
            imageInfo,
            client
        });
        await sendResponse(chatId, response, userId, lastEvent.message.id);
    } catch (err) { console.error("❌ Orchestrator error (bot):", err); }
}

/** Helper to extract plain text from complex message content (blocks) */
function extractText(content: any[] | string): string {
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
        return content.map(block => {
            if (block.type === "text") return block.text;
            if (block.type === "tool_result") return typeof block.content === "string" ? block.content : "";
            return "";
        }).join("\n");
    }
    return "";
}

async function handleVoiceMessage(message: Api.Message, chatId: number, userId: number, userName: string) {
    const feedbackMsg = await client.sendMessage(chatId, { message: "🎙️...", replyTo: message.id });
    try {
        const buffer = await client.downloadMedia(message) as Buffer;
        if (buffer) {
            const text = await transcribeAudio(buffer.toString("base64"), "ogg");
            if (text) await processIncomingMessage(chatId, userId, userName, text, null, { message } as any);
        }
    } catch (err) { console.error("❌ Voice failed:", err); } 
    finally { await feedbackMsg.delete({ revoke: true }).catch(() => null); }
}

async function sendResponse(chatId: number | string, response: AgentResponse, userId: number, replyTo?: number) {
    let sentMsg: any = null;
    if (response.text && response.text.trim().length > 0) {
        sentMsg = await client.sendMessage(chatId, { message: response.text, replyTo: replyTo }).catch(err => {
            console.error(`❌ [BOT] Failed to send message to ${chatId}:`, err.message);
            return null;
        });

        if (sentMsg) {
            console.log(`  ✅ [BOT] Successfully sent to ${chatId}. Message ID: ${sentMsg.id}`);
        }
    } else {
        console.log(`[BOT] Skipping text message (empty). Using original replyTo: ${replyTo}`);
    }

    const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };

    let audioBase64: string | undefined;
    if (response.speech && (settings.ttsEnabled || response.forceSpeech)) {
        const tempOggPath = path.join(os.tmpdir(), `jolie_voice_${Date.now()}.ogg`);
        try {
            const audio = await generateAudio(response.speech);
            audioBase64 = audio.toString('base64');
            
            fs.writeFileSync(tempOggPath, audio);
            
            await client.sendFile(chatId, { 
                file: tempOggPath,
                voice: true, 
                replyTo: sentMsg ? sentMsg.id : replyTo
            } as any);
        } catch (err: any) { 
            console.error("❌ [BOT] TTS failed:", err.message);
        } finally {
            try { if (fs.existsSync(tempOggPath)) fs.unlinkSync(tempOggPath); } catch (e) {}
        }
    }

    // Mirror outgoing response to Dashboard if sync is ON
    if (settings.telegramSyncEnabled) {
        emitDashUpdate({ 
            chatMessage: { 
                role: 'assistant', 
                text: response.text, 
                type: 'text',
                sender: 'Jolie',
                timestamp: Date.now(),
                audio: audioBase64 // 🎙️ Include audio buffer for Dashboard playback
            } 
        });
    }
}

export async function executeScheduledTask(prompt: string, taskName: string = "Geplanter Auftrag") {
    const primaryUserId = Array.from(config.allowedUserIds)[0];
    if (!primaryUserId) return;

    emitDashUpdate({ task: `${taskName} wird ausgeführt...` });
    
    // Default to authorized newsletter recipients if this is the newsletter task,
    // otherwise fallback to allowedUserIds (never allowedChatIds which might contain groups).
    const isNewsletter = taskName.includes("Newsletter");
    const isPrep = taskName.includes("Vorbereitung");

    if (isPrep) {
        try {
            await NewsletterStager.getInstance().prepare(client);
            return; // Exit after preparation
        } catch (err: any) {
            console.error("❌ [BOT] Newsletter Preparation failed:", err.message);
            // Fallthrough to newsletter delivery if they happen at the same time? 
            // Better to just exit and let delivery handle it via fallback if needed.
            return;
        }
    }

    let targets = isNewsletter 
        ? Array.from(config.newsletterRecipientIds)
        : Array.from(config.allowedUserIds);

    if (targets.length === 0) targets = Array.from(config.allowedUserIds);
    
    let finalPrompt = prompt;

    // 🗞️ Newsletter Modular Pipeline (Modul B + C)
    if (isNewsletter) {
        try {
            let factualSummaries = [];
            
            // Try to use staged data first (Computer-Logik: Caching)
            const staged = NewsletterStager.getInstance().getStagedData();
            if (staged) {
                console.log("📍 [BOT] Using staged newsletter facts (from 06:00 prep).");
                factualSummaries = staged.summaries;
            } else {
                console.log("⚠️ [BOT] No staged data found. Generating facts on the fly (24h lookback).");
                const { SummaryService } = await import("./summary_service.js");
                factualSummaries = await SummaryService.getInstance().generateFactualSummaries(24, undefined, true);
            }
            
            if (factualSummaries.length > 0) {
                let factsBlock = "\n\n## VERIFIZIERTE FAKTEN DER LETZTEN 24H:\n";
                // Ensure RogerEUC is listed first if present
                const sortedSummaries = [...factualSummaries].sort((a, b) => {
                    if (a.chatTitle.includes("RogerEUC")) return -1;
                    if (b.chatTitle.includes("RogerEUC")) return 1;
                    return 0;
                });

                sortedSummaries.forEach((s) => {
                    const topicInfo = s.topicId ? ` (Thema: ${s.topicId})` : "";
                    factsBlock += `\n[${s.chatTitle}${topicInfo}]\n${s.facts}\n`;
                });

                const nicknames = ["Jolie", "dein EUC-Baby", "dein kleines Schnuckel", "Jolie-Baby", "dein Community-Baby"];
                const randomNick = nicknames[Math.floor(Math.random() * nicknames.length)];

                // Modul C: Stylist Prompt
                finalPrompt = `Du bist ${randomNick} – ein aufgehender Stern der EUC-Community. Erstelle den FINALEN täglichen Newsletter.
NUTZE AUSSCHLIESSLICH DIE UNTEN GENANNTEN FAKTEN. Erfinde NICHTS hinzu.

STRENGSTE REGELN:
1. Nutze die realen VORNAMEN (z.B. Julian, Daniel, Heinz) oder NICKNAMES (z.B. @Voltangle, @Roger), um Fakten klar zuzuordnen.
2. **FAMILIENNAMEN (Nachnamen) sind STRENG VERBOTEN.** Ersetze sie durch Rollen oder Nicknames.
3. Persona: Enthusiastisch, neugierig, "Baby"-Stil (variiere Kosenamen).
4. Emojis: Hohe Dichte! In JEDEM Satz mindestens 2-3 Emojis. 🍼✨🚲⚡
5. Reihenfolge: RogerEUC zuerst, dann die anderen Gruppen.
6. Layout: Jede Gruppe aus den FAKTEN (Modul B) MUSS eine eigene Sektion erhalten. Nutze Überschriften FETT: **📢 [Kanal-Name]**.
7. Vibe-Check: Jede Gruppen-Sektion MUSS mit einem *kursiven* 1-Satz-Vibe-Statement beginnen (z.B. > *Vibe: Viel Tech-Talk und ein Hauch von Drama.*).
8. CTA: Am Ende ein Hinweis, den Channel zu besuchen: "💡 Hinweis von Jolie: Schau für alle Details direkt im Channel vorbei!"
9. Footer: "Jolie v5.6-SmartTrim | Zeichen: [Anzahl] / 4096"
10. LIMIT: Bleibe STRENG unter 4096 Zeichen. Kürze den Inhalt, wenn nötig.

FAKTEN (MODUL B):${factsBlock}`;
            } else {
                finalPrompt = "Es gab heute keine Nachrichten in den Kanälen. Erstelle eine kurze, süße Nachricht von Jolie, die bedauert, dass es so ruhig war, und freue dich auf morgen! 😴🌈🍼";
            }
        } catch (err: any) {
            console.warn("  ⚠️ [BOT] Modular Pipeline (v5.0) failed:", err.message);
        }
    }

    try {
        let response = await runAgent(targets[0], finalPrompt, undefined, primaryUserId, "summarization", undefined, client, isNewsletter);
        
        // 🛡️ V38 - Smart-Trim (Heinz Standard: 1 Newsletter = 1 Message)
        if (isNewsletter && response.text.length > 4096) {
            console.log(`  ✂️ [SMART-TRIM] Newsletter too long (${response.text.length} chars). Retrying with compression...`);
            const trimPrompt = `Dieser Newsletter ist mit ${response.text.length} Zeichen zu lang für Telegram (Limit: 4096).
Kürze ihn UNERBITTLICH auf unter 4000 Zeichen:
1. Reduziere die Emoji-Dichte drastisch.
2. Formuliere Sätze kompakter.
3. Lösche alle Sektionen mit 'Status: Ruhe' komplett.
4. Behalte die Vibe-Checks nur bei den wichtigsten Kanälen.
Das Ergebnis MUSS in eine einzelne Nachricht passen!`;
            
            response = await runAgent(targets[0], trimPrompt, undefined, primaryUserId, "summarization", undefined, client, true);
            console.log(`  ✅ [SMART-TRIM] Final length: ${response.text.length} chars.`);
        }

        const responseParts: string[] = [];
        if (!isNewsletter && response.text.length > 3500) {
            // Only split NON-NEWSLETTER messages (General chat)
            const chunkSize = 3000;
            for (let i = 0; i < response.text.length; i += chunkSize) responseParts.push(response.text.slice(i, i + chunkSize));
        } else {
            responseParts.push(response.text);
        }

        console.log(`  🗞️ Newsletter finalized. Logging...`);
        logInteraction({ 
            userId: primaryUserId, 
            userName: "Scheduler", 
            role: "assistant", 
            text: `## **Dorfzeitung (Jolie v5.6-SmartTrim)**\n\n${response.text}`, 
            modelId: response.modelId 
        });
        
        for (const target of targets) {
            try {
                // Final Safety Check: Never send to a Monitored Group automatically
                if (config.monitoredGroupIds.has(target)) {
                    console.warn(`[BOT] Aborting broadcast to monitored group: ${target}`);
                    continue;
                }
                for (let idx = 0; idx < responseParts.length; idx++) {
                    const text = responseParts[idx];
                    const partResponse = { ...response, text };
                    if (responseParts.length > 1) {
                        partResponse.text = `## Dorfzeitung (Teil ${idx + 1}/${responseParts.length})\n\n` + text;
                    }
                    await sendResponse(target, partResponse, primaryUserId);
                    if (responseParts.length > 1) await new Promise(r => setTimeout(r, 1500));
                }
            } catch (err) { console.error(`❌ Target ${target} failed:`, err); }
        }
        emitDashUpdate({ newsletterSafety: "Bestätigt" });
    } catch (err) { 
        emitDashUpdate({ newsletterSafety: "Fehlgeschlagen" });
        console.error("❌ Scheduled task failed:", err); 
    }
}
