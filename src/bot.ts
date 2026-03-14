import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage, type NewMessageEvent } from "telegram/events/index.js";
import { Api } from "telegram/tl/index.js";
import { config } from "./config.js";
import { transcribeAudio, generateAudio } from "./llm.js";
import { runAgent, type AgentResponse, type ImageInfo } from "./agent.js";
import { logInteraction, getLogSize } from "./logger.js";
import { modelsManager } from "./models_manager.js";
import { getTavilyUsage, TAVILY_CREDIT_LIMIT } from "./usage_tracker.js";
import { getMemorySizes } from "./memory.js";
import { getMemoryStats } from "./vector_store.js";
import { logGroupMessage } from "./chat_logger.js";
import { getAllTasks } from "./scheduler.js";
import { getSystemStatusReport } from "./status_info.js";
import { getSystemHelpText } from "./help_info.js";
import { diagnostics } from "./diagnostics.js";
import * as fs from "fs";
import * as path from "path";
import input from "input";

// ─── Persistence ─────────────────────────────────────────────────────────────

interface UserSettings {
    ttsEnabled: boolean;
}

const SETTINGS_FILE = path.join(process.cwd(), "save", "user_settings.json");

function loadSettings(): Record<number, UserSettings> {
    try {
        if (fs.existsSync(SETTINGS_FILE)) {
            const data = fs.readFileSync(SETTINGS_FILE, "utf-8");
            return JSON.parse(data);
        }
    } catch (e) {
        console.error("❌ Failed to load settings:", e);
    }
    return {};
}

function saveSettings(settings: Record<number, UserSettings>) {
    try {
        const dir = path.dirname(SETTINGS_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    } catch (e) {
        console.error("❌ Failed to save settings:", e);
    }
}

const globalUserSettings = loadSettings();

// ─── Client Setup ───────────────────────────────────────────────────────────

let cachedMe: Api.User | null = null;
const session = new StringSession(config.telegramSession);

export const client = new TelegramClient(
    session,
    config.telegramApiId,
    config.telegramApiHash,
    {
        connectionRetries: 5,
    }
);

// ─── Startup ────────────────────────────────────────────────────────────────

export async function startClient(): Promise<void> {
    await client.start({
        phoneNumber: async () =>
            await input.text("📱 Enter your phone number (with country code): "),
        password: async () =>
            await input.text("🔑 Enter your 2FA password (if set): "),
        phoneCode: async () =>
            await input.text("📩 Enter the login code Telegram sent you: "),
        onError: (err) => console.error("❌ Login error:", err),
    });

    // Save session for future runs
    const savedSession = client.session.save() as unknown as string;
    console.log(
        "\n  💾 Session string (paste into .env as TELEGRAM_SESSION_STRING):"
    );
    console.log(`  ${savedSession}\n`);

    // Auto-save to .env if it's empty
    if (!config.telegramSession) {
        try {
            const envPath = path.join(process.cwd(), ".env");
            let envContent = fs.readFileSync(envPath, "utf-8");
            envContent = envContent.replace(
                "TELEGRAM_SESSION_STRING=",
                `TELEGRAM_SESSION_STRING=${savedSession}`
            );
            fs.writeFileSync(envPath, envContent);
            console.log("  ✅ Session string auto-saved to .env\n");
        } catch {
            console.warn("  ⚠️ Could not auto-save session to .env. Please copy it manually.\n");
        }
    }

    const me = await client.getMe() as Api.User;
    cachedMe = me;
    const myId = me.id?.valueOf();
    const myName = me.firstName || me.username || "Jolie";

    console.log(`  ✅ Gravity Claw is online as ${myName} (ID: ${myId})`);
    console.log(`  🔒 Only responding to user IDs: ${[...config.allowedUserIds].join(", ")}`);
    console.log(`  📡 Listening for messages...\n`);

    // ─── Register Event Handlers ─────────────────────────────────────────

    client.addEventHandler(handleNewMessage, new NewMessage({}));
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function isAllowed(userId: number | bigint): boolean {
    return config.allowedUserIds.has(Number(userId));
}

function getChatId(event: NewMessageEvent): number {
    return Number(event.message.chatId || event.message.peerId);
}

async function getUserId(event: NewMessageEvent): Promise<number> {
    const sender = await event.message.getSender();
    if (sender && "id" in sender) {
        return Number(sender.id);
    }
    return 0;
}

async function getUserName(event: NewMessageEvent): Promise<string> {
    const sender = await event.message.getSender();
    if (sender && "firstName" in sender) {
        return (sender as Api.User).firstName || "Unknown";
    }
    return "Unknown";
}

// ─── Main Message Handler ───────────────────────────────────────────────────
/** Buffer for grouping split messages (e.g. text + media forwarded separately) */
interface InteractionBuffer {
    events: NewMessageEvent[];
    timer: NodeJS.Timeout | null;
}
const interactionBuffers = new Map<number, InteractionBuffer>();

/** Per-chat locks to ensure sequential processing */
const chatLocks = new Map<number, Promise<void>>();
/** Persistent deduplication of message IDs */
const HANDLED_MESSAGES_FILE = path.join(process.cwd(), "save", "handled_messages.json");
let handledMessages: Set<string> = new Set();

try {
    if (fs.existsSync(HANDLED_MESSAGES_FILE)) {
        const data = fs.readFileSync(HANDLED_MESSAGES_FILE, "utf-8");
        handledMessages = new Set(JSON.parse(data));
    }
} catch { /* ignore */ }

function saveHandledMessages() {
    const arr = Array.from(handledMessages).slice(-1000); // Keep last 1000
    fs.writeFileSync(HANDLED_MESSAGES_FILE, JSON.stringify(arr));
}

let justStarted = true;
async function checkRecoveredMessages() {
    if (!justStarted) return;
    justStarted = false;
    // Optional: add logic here to notify user if a message was interrupted
}

async function handleNewMessage(event: NewMessageEvent): Promise<void> {
    // CRITICAL: Never respond to our own messages
    if (event.message.out) return;

    const messageId = `${event.message.chatId || event.message.peerId}_${event.message.id}`;
    if (handledMessages.has(messageId)) return;
    handledMessages.add(messageId);
    saveHandledMessages();

    const chatId = getChatId(event);
    
    // Manage Interaction Buffer (Congregation)
    let buffer = interactionBuffers.get(chatId);
    if (!buffer) {
        buffer = { events: [], timer: null };
        interactionBuffers.set(chatId, buffer);
    }
    
    // Add current event to buffer
    buffer.events.push(event);
    
    // Restart timer (Sliding Window: 1200ms)
    if (buffer.timer) clearTimeout(buffer.timer);
    
    buffer.timer = setTimeout(() => {
        const finalBuffer = interactionBuffers.get(chatId);
        if (!finalBuffer) return;
        
        interactionBuffers.delete(chatId);
        
        // Push merged work to the chat lock queue
        const previousLock = chatLocks.get(chatId) || Promise.resolve();
        const newLock = (async () => {
            try {
                await previousLock;
                await processMergedInteraction(chatId, finalBuffer.events);
            } catch (err: any) {
                console.error(`❌ Error in merged interaction for chat ${chatId}:`, err);
            }
        })();
        chatLocks.set(chatId, newLock);
        newLock.finally(() => {
            if (chatLocks.get(chatId) === newLock) chatLocks.delete(chatId);
        });
    }, 1200);
}

/** The actual logic for processing a group of merged messages */
async function processMergedInteraction(chatId: number, events: NewMessageEvent[]): Promise<void> {
    const firstEvent = events[0];
    if (!firstEvent) return;

    // 1. Common Metadata
    const userId = await getUserId(firstEvent);
    const userName = await getUserName(firstEvent);

    // Security: only respond to allowed users
    if (!isAllowed(userId)) {
        console.log(`🚫 Ignored message from unauthorized user: ${userId}`);
        return;
    }

    // ── Group Chat Handling (Silent Logger) ──────────────────────────────
    if (firstEvent.isGroup || firstEvent.isChannel) {
        for (const event of events) {
            const msg = event.message;
            const text = msg.text || "";
            const chat = await msg.getChat();
            const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title || "Unknown Group" : "Unknown Group";
            logGroupMessage(chatId, chatTitle, userName, text);
        }
        return; // NEVER respond in groups
    }

    // 2. Synthesize Content
    let combinedText = "";
    let photoMessage: any = null;
    let voiceMessage: any = null;

    for (const event of events) {
        const msg = event.message;
        if (msg.text) combinedText += (combinedText ? "\n" : "") + msg.text;
        if (msg.photo || (msg.document && msg.document.mimeType?.startsWith("image/"))) {
            if (!photoMessage) photoMessage = msg; // Prioritize the first photo
        }
        if (msg.voice && !voiceMessage) voiceMessage = msg;
    }

    // ── Log interaction ──────────────────
    logInteraction({
        userId,
        userName,
        role: "user",
        text: combinedText || (photoMessage ? "[Merged photo]" : "[Merged event]"),
    });

    // ── Process Based on Dominant Content ────────────────────────────────

    // Prioritize Voice if present in the merge
    if (voiceMessage) {
        // Find the event that contained the voice message
        const voiceEvent = events.find(e => e.message.id === voiceMessage.id);
        if (voiceEvent) {
            await handleVoiceMessage(voiceEvent, chatId, userId, userName);
            return;
        }
    }

    // Otherwise proceed with Agent (supports text + image)
    await processIncomingMessage(chatId, userId, userName, combinedText, photoMessage, events[events.length - 1]);
}

/** Internal logic for handling a single synthesized interaction */
async function processIncomingMessage(
    chatId: number, 
    userId: number, 
    userName: string, 
    text: string, 
    photoMessage: any, 
    lastEvent: NewMessageEvent
): Promise<void> {
    const message = lastEvent.message;

    // ── Voice Message Handling ────────────────────────────────────────────
    if (message.voice) {
        await handleVoiceMessage(lastEvent, chatId, userId, userName);
        return;
    }

    // ── Image Handling ────────────────────────────────────────────────────
    let imageInfo: ImageInfo | undefined;
    let feedbackMsg: any = null;

        if (photoMessage) {
            console.log(`📸 Image detected from ${userName}`);
            
            // Give user immediate feedback
            feedbackMsg = await photoMessage.reply({ message: "📸 Ich schaue mir das Bild an..." }).catch(() => null);
            
            try {
                diagnostics.trace("Vision", 1, "Re-fetching message for fresh fileReference...");
                // Forwarded messages often need a fresh reference to avoid 404
                const freshMessages = await client.getMessages(chatId, { ids: [photoMessage.id] });
                const fetchMsg = freshMessages[0] || photoMessage;
    
                diagnostics.trace("Vision", 2, "Downloading media (timeout: 30s)...");
                // Download with a promise-based timeout to prevent hanging the event loop
                const downloadPromise = client.downloadMedia(fetchMsg);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Download timeout")), 30000));
                
                const buffer = await Promise.race([downloadPromise, timeoutPromise]) as Buffer;
                diagnostics.trace("Vision", 3, "Download call finished.");
                
                if (buffer && buffer.length > 0) {
                    const sizeMB = buffer.length / (1024 * 1024);
                    console.log(`  [Vision] Success: ${sizeMB.toFixed(2)} MB`);
                    
                    if (sizeMB > 5) {
                        throw new Error("Bild ist zu groß (Max 5MB für die KI).");
                    }
    
                    imageInfo = {
                        data: buffer.toString("base64"),
                        mimeType: photoMessage.document?.mimeType || "image/jpeg"
                    };
                } else {
                    throw new Error("Download lieferte keine Daten.");
                }
            } catch (err: any) {
                console.error("  [Vision] ❌ Download failed:", err);
                try {
                    const errorMsg = `⚠️ Bild-Fehler (E2): ${err.message || "Download fehlgeschlagen"}. Bitte versuche es mit einem kleineren Bild.`;
                    await photoMessage.reply({ message: errorMsg });
                    logInteraction({ userId, role: "assistant", text: `[DIAGNOSTIC] ${errorMsg}`, modelId: "internal/error-e2" });
                } catch { /* connection likely broken */ }
                if (feedbackMsg) await feedbackMsg.delete({ revoke: true }).catch(() => null);
                return; 
            } 
        }

    // ── Text/Caption Handling ────────────────────────────────────────────
    if (!text && !imageInfo) {
        if (feedbackMsg) await feedbackMsg.delete({ revoke: true }).catch(() => null);
        return; // Ignore messages without text or image
    }

    const userQuery = text || (imageInfo ? "[Bild hochgeladen]" : "");
    const normalizedText = userQuery.trim().toLowerCase();

    if (normalizedText.includes("help")) {
        const help = getSystemHelpText();
        await sendResponse(chatId, { text: help.text, speech: help.speech, modelId: "internal/help-info" }, userId);
        return;
    }

    if (normalizedText.startsWith("/voice")) {
        await handleVoiceCommand(lastEvent, userId, normalizedText);
        return;
    }

    if (normalizedText.includes("status")) {
        await sendStatusReport(lastEvent, userId);
        return;
    }

    if (normalizedText.startsWith("/debug vision")) {
        if (!imageInfo) {
            await message.reply({ message: "🔍 Debug: Bitte hänge ein Bild an diesen Befehl an." });
        } else {
            await lastEvent.message.reply({ message: "🔍 Debug: Bild-Download erfolgreich. Base64-Länge: " + imageInfo.data.length + " Zeichen. LLM-Aufruf wird jetzt testweise übersprungen." });
        }
        if (feedbackMsg) await feedbackMsg.delete({ revoke: true }).catch(() => null);
        return;
    }

    // Regular text message → agent
    console.log(`\n📨 Merged Interaction from ${userName}: ${text}`);

    // Send "typing" action
    try {
        await client.invoke(new Api.messages.SetTyping({
            peer: chatId,
            action: new Api.SendMessageTypingAction(),
        }));
    } catch { /* ignore */ }

    const typingInterval = setInterval(async () => {
        try {
            await client.invoke(new Api.messages.SetTyping({
                peer: chatId,
                action: new Api.SendMessageTypingAction(),
            }));
        } catch { /* ignore */ }
    }, 4000);

    try {
        const agentResponse = await runAgent(chatId, userQuery, imageInfo);

        logInteraction({
            userId,
            userName,
            role: "assistant",
            text: agentResponse.text,
            modelId: agentResponse.modelId,
        });

        await sendResponse(lastEvent.message.chatId?.valueOf() || chatId, agentResponse, userId);
    } catch (error: any) {
        console.error("❌ Agent error:", error);
        try {
            const errorMsg = `⚠️ Verarbeitungs-Fehler (E3): ${error.message || 'Unbekannt'}`;
            await message.reply({ message: errorMsg });
            logInteraction({ userId, role: "assistant", text: `[DIAGNOSTIC] ${errorMsg}`, modelId: "internal/error-e3" });
        } catch { /* connection likely broken */ }
    } finally {
        clearInterval(typingInterval);
        // Clean up "looking at photo" message at the VERY end
        if (feedbackMsg) await feedbackMsg.delete({ revoke: true }).catch(() => null);
    }
}

// ─── Scheduled Execution ────────────────────────────────────────────────────

/**
 * Called by the background scheduler when a cron job fires.
 * Injects a message as if the primary user sent it, runs the agent,
 * and sends the result to the primary user via Telegram.
 */
export async function executeScheduledTask(prompt: string): Promise<void> {
    // Only reliable way to know who to send to is the primary allowed user id
    const primaryUserId = Array.from(config.allowedUserIds)[0];
    if (!primaryUserId) {
        console.error("❌ Cannot execute scheduled task: No allowed user ID configured.");
        return;
    }

    console.log(`\n🤖 [SCHEDULER] Running agent loop for scheduled task...`);

    logInteraction({
        userId: primaryUserId,
        userName: "System (Scheduled)",
        role: "user",
        text: prompt,
    });

    try {
        const agentResponse = await runAgent(primaryUserId, prompt);

        logInteraction({
            userId: primaryUserId,
            userName: "System (Scheduled)",
            role: "assistant",
            text: agentResponse.text,
            modelId: agentResponse.modelId,
        });

        await sendResponse(primaryUserId, agentResponse, primaryUserId);
    } catch (error) {
        console.error("❌ Scheduled task agent error:", error);
        await sendResponse(primaryUserId, { text: "⚠️ Ein zeitgesteuerter Hintergrund-Task ist fehlgeschlagen. Bitte prüfe die Logs.", modelId: "internal/error" }, primaryUserId);
    }
}

// ─── Voice Handler ──────────────────────────────────────────────────────────

async function handleVoiceMessage(
    event: NewMessageEvent,
    chatId: number,
    userId: number,
    userName: string
): Promise<void> {
    const message = event.message;
    console.log(`\n🎙️ Voice message from ${userName} (${userId})`);

    try {
        // 1. Download the voice message using gramjs
        const buffer = await client.downloadMedia(message) as Buffer;
        if (!buffer) throw new Error("Could not download voice message");

        const base64 = buffer.toString("base64");

        // 2. Transcribe
        const text = await transcribeAudio(base64, "ogg");
        console.log(`  📝 Transcribed: "${text}"`);

        logInteraction({
            userId,
            userName,
            role: "user",
            text: `[Voice Message] ${text}`,
        });

        if (!text) {
            await message.reply({ message: "I couldn't hear anything in that voice message. Could you try again?" });
            return;
        }

        // Show user what was transcribed
        message.reply({ message: `🎙️ Ich habe verstanden: "${text}"` }).catch(console.error);

        // 3. Voice Command Detection
        const normalized = text.trim().toLowerCase().replace(/[.,!?]/g, "").trim();
        const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };

        if (normalized.includes("status") || normalized.includes("system status")) {
            await sendStatusReport(event, userId);
            return;
        }

        if (normalized.includes("log") && !normalized.includes("status")) {
            await message.reply({ message: `📁 **Log-Datei Größe:** \`${getLogSize()}\`` });
            return;
        }

        if (normalized.includes("credit") || normalized.includes("suchanfrage")) {
            const used = getTavilyUsage();
            const remaining = TAVILY_CREDIT_LIMIT - used;
            await message.reply({
                message: `🌐 **Tavily Such-Credits**\nVerbraucht: \`${used}\`\nVerbleibend: \`${remaining}\`\nLimit: \`${TAVILY_CREDIT_LIMIT}/Monat\``,
            });
            return;
        }

        if (normalized.includes("voice on") || normalized.includes("stimme an") || normalized.includes("sprachausgabe an")) {
            settings.ttsEnabled = true;
            globalUserSettings[userId] = settings;
            saveSettings(globalUserSettings);
            await message.reply({ message: "🔊 Sprachausgabe ist jetzt **aktiviert ✅**" });
            return;
        }

        if (normalized.includes("voice off") || normalized.includes("stimme aus") || normalized.includes("sprachausgabe aus")) {
            settings.ttsEnabled = false;
            globalUserSettings[userId] = settings;
            saveSettings(globalUserSettings);
            await message.reply({ message: "🔇 Sprachausgabe ist jetzt **deaktiviert ❌**" });
            return;
        }

        if (normalized.includes("voice") && !normalized.includes("on") && !normalized.includes("off") && !normalized.includes("an") && !normalized.includes("aus")) {
            const currentStatus = settings.ttsEnabled ? "aktiviert ✅" : "deaktiviert ❌";
            await message.reply({ message: `🔊 Sprachausgabe ist aktuell **${currentStatus}**\n\n_Sage "Voice on" oder "Voice off" zum Umschalten._` });
            return;
        }

        if (["help"].includes(normalized)) {
            const help = getSystemHelpText();
            await message.reply({ message: help.text });
            return;
        }

        // 4. Regular message: run agent
        const agentResponse = await runAgent(chatId, text);

        logInteraction({
            userId,
            userName,
            role: "assistant",
            text: agentResponse.text,
            modelId: agentResponse.modelId,
        });

        await sendResponse(chatId, agentResponse, userId);
    } catch (error: any) {
        console.error("❌ Voice processing error:", error);
        await message.reply({
            message: `⚠️ Fehler bei der Audio-Verarbeitung:\n${error.message}\n\nBitte überprüfe die Logs oder versuche es als Text.`,
        });
    }
}

// ─── Command Handlers ───────────────────────────────────────────────────────

async function handleVoiceCommand(event: NewMessageEvent, userId: number, normalizedText: string): Promise<void> {
    const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };
    const arg = normalizedText.replace("/voice", "").trim();

    if (arg === "on" || arg === "an") {
        settings.ttsEnabled = true;
    } else if (arg === "off" || arg === "aus") {
        settings.ttsEnabled = false;
    } else if (arg === "toggle") {
        settings.ttsEnabled = !settings.ttsEnabled;
    } else if (!arg) {
        const currentStatus = settings.ttsEnabled ? "aktiviert ✅" : "deaktiviert ❌";
        await event.message.reply({
            message: `Aktueller Status der Sprachausgabe: **${currentStatus}**\n\nNutze:\n\`/voice on\` - Einschalten\n\`/voice off\` - Ausschalten\n\`/voice toggle\` - Umschalten`,
        });
        return;
    }

    globalUserSettings[userId] = settings;
    saveSettings(globalUserSettings);

    const status = settings.ttsEnabled ? "aktiviert ✅" : "deaktiviert ❌";
    await event.message.reply({ message: `Sprachausgabe ist jetzt ${status}` });
}

async function sendStatusReport(event: NewMessageEvent, userId: number): Promise<void> {
    const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };
    const report = await getSystemStatusReport(settings.ttsEnabled);
    await sendResponse(event.message.chatId?.valueOf() || getChatId(event), { text: report.text, speech: report.speech, modelId: "internal/system-report" }, userId);
}

// ─── Response Helper ────────────────────────────────────────────────────────

import { CustomFile } from "telegram/client/uploads.js";

async function sendResponse(chatOrPeerId: any, response: string | AgentResponse, userId: number): Promise<void> {
    const settings = userId ? globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault } : { ttsEnabled: false };
    const responseText = typeof response === "string" ? response : response.text;
    const speechText = typeof response === "string" ? response : (response.speech || response.text);

    // If TTS is enabled, generate and send audio first
    if (settings.ttsEnabled) {
        try {
            const cleanText = speechText.replace(/[\*\_\[\]\(\)\#\-\+]/g, "");
            const audioBuffer = await generateAudio(cleanText);

            // Send voice note
            await client.sendFile(chatOrPeerId, {
                file: new CustomFile("voice.ogg", audioBuffer.length, "", audioBuffer),
                voiceNote: true,
                attributes: [
                    new Api.DocumentAttributeAudio({
                        voice: true,
                        duration: 0,
                    }),
                ],
            });
        } catch (error) {
            console.error("❌ TTS Generation/Send failed:", error);
        }
    }

    // Always send the text
    if (responseText.length <= 4096) {
        await client.sendMessage(chatOrPeerId, { message: responseText });
    } else {
        const chunks = splitMessage(responseText, 4096);
        for (const chunk of chunks) {
            await client.sendMessage(chatOrPeerId, { message: chunk });
        }
    }
}

function splitMessage(text: string, maxLength: number): string[] {
    const chunks: string[] = [];
    let remaining = text;

    while (remaining.length > 0) {
        if (remaining.length <= maxLength) {
            chunks.push(remaining);
            break;
        }

        let splitIndex = remaining.lastIndexOf("\n", maxLength);
        if (splitIndex === -1 || splitIndex < maxLength * 0.5) {
            splitIndex = remaining.lastIndexOf(" ", maxLength);
        }
        if (splitIndex === -1 || splitIndex < maxLength * 0.5) {
            splitIndex = maxLength;
        }

        chunks.push(remaining.slice(0, splitIndex));
        remaining = remaining.slice(splitIndex).trimStart();
    }

    return chunks;
}
