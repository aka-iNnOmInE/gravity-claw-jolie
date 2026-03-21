import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage, NewMessageEvent } from "telegram/events/index.js";
import { config } from "./config.js";
import { transcribeAudio, generateAudio } from "./llm.js";
import { runAgent, type AgentResponse, type ImageInfo } from "./agent.js";
import { logInteraction } from "./logger.js";
import { diagnostics } from "./diagnostics.js";
import { VoIPManager } from "./voip-manager.js";
import { emitDashUpdate } from "./dash-events.js";
import { globalUserSettings, saveSettings } from "./settings.js";
import { processInteraction } from "./orchestrator.js";
import { MaintenanceManager } from "./maintenance_manager.js";
import * as fs from "fs";
import * as path from "path";
import { logGroupMessage } from "./chat_logger.js";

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
let lastHeartbeat = Date.now();
let isWatchdogRestarting = false;
let cachedMe: Api.User | null = null;
const STARTUP_TIME = Math.floor(Date.now() / 1000); // 🛡️ Silent Start
const handledMessages: Set<string> = new Set();
const interactionBuffers = new Map<number, { events: NewMessageEvent[]; timer: NodeJS.Timeout | null }>();
const chatLocks = new Map<number, Promise<void>>();
let lastLatencyMs: number = -1; // 📡 MTProto Ping Monitor

function debugLog(context: string, message: string) {
    console.log(`[${context}] ${message}`);
}

export async function startClient(): Promise<void> {
    console.log("  🚀 [START] Jolie is waking up...");

    // 1. Setup Event Handlers
    client.addEventHandler(async (update: any) => {
        try {
            lastHeartbeat = Date.now();
            const type = update?.className || update?.constructor?.name || "Upd";
            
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
                const text = msg.text || msg.message || "Media";
                const senderId = msg.senderId || msg.fromId?.userId || msg.userId;
                const messageId = `${msg.chatId || msg.peerId || senderId}_${msg.id}`;
                
                if (handledMessages.has(messageId)) return;
                handledMessages.add(messageId);
                
                // Proactive Group Logging (Independent of Startup Time to ensure Newsletter has data)
                const isGroup = msg.peerId && (msg.peerId.className === "PeerChat" || msg.peerId.className === "PeerChannel");
                if (isGroup) {
                    const chat = await msg.getChat().catch(() => null);
                    const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title : "Unknown Group";
                    logGroupMessage(Number(msg.chatId), chatTitle, "User", text);
                }

                // 🛡️ Silent Start: Ignore messages sent during downtime for AGENT RESPONSE
                if (msg.date && msg.date < STARTUP_TIME) {
                    console.log(`[BOT] Ignoring stale message for response: ${messageId} (from ${new Date(msg.date * 1000).toLocaleTimeString()})`);
                    return;
                }

                await handleNewMessage({ message: msg } as any);
            }
        } catch (e: any) {
            console.error("❌ [BOT] Handler Error:", e.message);
        }
    });

    // 2. Connection with Timeout
    console.log("  🔍 [INIT] Connecting MTProto Userbot...");
    try {
        await Promise.race([
            client.connect(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 30000))
        ]);
        cachedMe = await client.getMe() as Api.User;
        console.log(`  ✅ Logged in as: @${cachedMe.username}`);
        await client.getDialogs({ limit: 5 }).catch(() => null);
    } catch (err: any) {
        console.error(`  ❌ Connection failed: ${err.message}`);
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

    console.log("  ✨ [READY] Jolie is online.");
    VoIPManager.getInstance().setClient(client);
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

    if (!config.allowedUserIds.has(userId)) return;
    
    let buffer = interactionBuffers.get(chatId) || { events: [], timer: null };
    interactionBuffers.set(chatId, buffer);
    buffer.events.push(event);

    if (buffer.timer) clearTimeout(buffer.timer);
    buffer.timer = setTimeout(() => {
        interactionBuffers.delete(chatId);
        const previousLock = chatLocks.get(chatId) || Promise.resolve();
        chatLocks.set(chatId, (async () => {
            try {
                await previousLock;
                await processMergedInteraction(chatId, buffer.events);
                for (const ev of buffer.events) {
                    handledMessages.add(`${ev.message.chatId || ev.message.peerId}_${ev.message.id}`);
                }
            } catch (err) { console.error(`❌ Chat ${chatId} error:`, err); }
        })());
    }, 1200);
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
        if (e.message.photo) { photoMsg = e.message; type = 'image'; }
        if (e.message.voice) { voiceMsg = e.message; type = 'voice'; }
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
    console.log(`[BOT] Sending response to ${chatId}: "${response.text.slice(0, 50)}..."`);
    const sentMsg = await client.sendMessage(chatId, { message: response.text, replyTo: replyTo }).catch(err => {
        console.error(`❌ [BOT] Failed to send message to ${chatId}:`, err.message);
        return null;
    });

    if (!sentMsg) return;

    const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };

    let audioBase64: string | undefined;
    if (response.speech && (settings.ttsEnabled || response.forceSpeech)) {
        try {
            const audio = await generateAudio(response.speech);
            audioBase64 = audio.toString('base64');
            await client.sendFile(chatId, { 
                file: audio, 
                voice: true, 
                replyTo: sentMsg.id,
                attributes: [
                    new Api.DocumentAttributeAudio({ voice: true, duration: 1 }),
                    new Api.DocumentAttributeFilename({ fileName: "speech.ogg" })
                ]
            } as any);
        } catch (err) { console.error("❌ TTS failed:", err); }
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
    let targets = (taskName.includes("Newsletter")) 
        ? Array.from(config.newsletterRecipientIds)
        : Array.from(config.allowedUserIds);

    if (targets.length === 0) targets = Array.from(config.allowedUserIds);
    
    try {
        const response = await runAgent(targets[0], prompt, undefined, primaryUserId, "Scheduler", client);
        logInteraction({ userId: primaryUserId, userName: "Scheduler", role: "assistant", text: response.text, modelId: response.modelId });
        
        for (const target of targets) {
            try {
                // Final Safety Check: Never send to a Monitored Group automatically
                if (config.monitoredGroupIds.has(target)) {
                    console.warn(`[BOT] Aborting broadcast to monitored group: ${target}`);
                    continue;
                }
                await sendResponse(target, response, primaryUserId);
            } catch (err) { console.error(`❌ Target ${target} failed:`, err); }
        }
    } catch (err) { console.error("❌ Scheduled task failed:", err); }
}
