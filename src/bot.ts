import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage, type NewMessageEvent } from "telegram/events/index.js";
import { Api } from "telegram/tl/index.js";
import { config } from "./config.js";
import { runAgent } from "./agent.js";
import { transcribeAudio, generateAudio } from "./llm.js";
import { logInteraction, getLogSize } from "./logger.js";
import { modelsManager } from "./models_manager.js";
import { getTavilyUsage, TAVILY_CREDIT_LIMIT } from "./usage_tracker.js";
import { getMemorySizes } from "./memory.js";
import { getMemoryStats } from "./vector_store.js";
import { logGroupMessage } from "./chat_logger.js";
import { getAllTasks } from "./scheduler.js";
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

async function handleNewMessage(event: NewMessageEvent): Promise<void> {
    const message = event.message;
    const text = message.text || "";
    const chatId = getChatId(event);
    const userId = await getUserId(event);
    const userName = await getUserName(event);

    // Ignore our own messages
    const me = await client.getMe() as Api.User;
    if (userId === Number(me.id)) return;

    // ── Group Chat Handling (Silent Logger) ──────────────────────────────
    if (event.isGroup || event.isChannel) {
        const chat = await message.getChat();
        const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title || "Unknown Group" : "Unknown Group";

        // Always log silently
        logGroupMessage(chatId, chatTitle, userName, text);

        // NEVER respond in groups — user must request summaries in private chat
        return;
    }

    // ── Private Messages ─────────────────────────────────────────────────

    // Security: only respond to allowed users
    if (!isAllowed(userId)) {
        console.log(`🚫 Ignored message from unauthorized user: ${userId}`);
        return;
    }

    // ── Voice Message Handling ────────────────────────────────────────────
    if (message.voice) {
        await handleVoiceMessage(event, chatId, userId, userName);
        return;
    }

    // ── Text Message Handling ────────────────────────────────────────────
    if (!text) return;

    // Handle commands
    const normalizedText = text.trim().toLowerCase();

    if (normalizedText === "/start") {
        await message.reply({
            message: "🦾 **Gravity Claw** ist bereit.\nSchreib mir einfach oder schick eine Sprachnachricht.\n\nBefehle:\n/status - System-Status & Speicher\n/voice - Sprachausgabe konfigurieren",
        });
        return;
    }

    if (normalizedText.startsWith("/voice")) {
        await handleVoiceCommand(event, userId, normalizedText);
        return;
    }

    if (normalizedText === "/status" || normalizedText === "status") {
        await sendStatusReport(event, userId);
        return;
    }

    // Regular text message → agent
    console.log(`\n📨 Text msg from ${userName}: ${text}`);

    logInteraction({
        userId,
        userName,
        role: "user",
        text,
    });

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
        const agentResponse = await runAgent(chatId, text);

        logInteraction({
            userId,
            userName,
            role: "assistant",
            text: agentResponse.text,
            modelId: agentResponse.modelId,
        });

        await sendResponse(event.message.chatId?.valueOf() || chatId, agentResponse.text, userId);
    } catch (error) {
        console.error("❌ Agent error:", error);
        await message.reply({ message: "⚠️ Something went wrong processing your message. Check the logs." });
    } finally {
        clearInterval(typingInterval);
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

        await sendResponse(primaryUserId, agentResponse.text, primaryUserId);
    } catch (error) {
        console.error("❌ Scheduled task agent error:", error);
        await sendResponse(primaryUserId, "⚠️ Ein zeitgesteuerter Hintergrund-Task ist fehlgeschlagen. Bitte prüfe die Logs.", primaryUserId);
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
            const helpText = [
                "🎤 **Verfügbare Sprachbefehle:**",
                "",
                "📊 *Status* → System-Übersicht",
                "📁 *Log* → Log-Dateigröße",
                "🌐 *Credits* → Tavily Such-Credits",
                "🔊 *Voice* → Sprachausgabe-Status",
                "✅ *Voice on* → Vorlesen einschalten",
                "❌ *Voice off* → Vorlesen ausschalten",
                "❓ *Help* → Diese Liste",
                "",
                "_Alles andere wird als normale Frage verarbeitet._",
            ].join("\n");
            await message.reply({ message: helpText });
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

        await sendResponse(chatId, agentResponse.text, userId);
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
    const preferredModel = modelsManager.getBestModel();
    const failedCount = modelsManager.getFailedModelsCount();
    const logSize = getLogSize();
    const ttsStatus = settings.ttsEnabled ? "Aktiviert ✅" : "Deaktiviert ❌";
    const tavilyUsage = getTavilyUsage();
    
    // Get active tasks safely
    let tasksList = "";
    try {
        const tasks = getAllTasks().filter(t => t.is_active === 1);
        if (tasks.length > 0) {
            tasksList = "\n" + tasks.map(t => `  • ${t.name} (\`${t.cron_expr}\`)`).join("\n");
        } else {
            tasksList = " keine";
        }
    } catch (e) {
        tasksList = " (Datenbank lädt...)";
    }

    const report = [
        "📊 **System Status**",
        `🤖 **Modell:** \`${preferredModel}\``,
        `⏳ **Cool-off:** ${failedCount} Modelle pausiert`,
        `🔊 **Sprachausgabe:** ${ttsStatus}`,
        `📁 **Log-Größe:** \`${logSize}\``,
        `🌐 **Tavily Credits:** \`${tavilyUsage} / ${TAVILY_CREDIT_LIMIT}\``,
        `🧠 **Gedächtnis:** user.md \`${getMemorySizes().user}\` | memory.md \`${getMemorySizes().memory}\``,
        `🗄️ **Vektor-DB:** \`${getMemoryStats().count}\` Einträge (\`${getMemoryStats().dbSize}\`)`,
        `⏰ **Geplante Tasks:**${tasksList}`,
        "",
        "Tipp: Nutze /voice um die Sprache zu ändern.",
    ].join("\n");

    await event.message.reply({ message: report });
}

// ─── Response Helper ────────────────────────────────────────────────────────

import { CustomFile } from "telegram/client/uploads.js";

async function sendResponse(chatOrPeerId: any, response: string, userId: number): Promise<void> {
    const settings = userId ? globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault } : { ttsEnabled: false };

    // If TTS is enabled, generate and send audio first
    if (settings.ttsEnabled) {
        try {
            const cleanText = response.replace(/[\*\_\[\]\(\)\#\-\+]/g, "");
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
    if (response.length <= 4096) {
        await client.sendMessage(chatOrPeerId, { message: response });
    } else {
        const chunks = splitMessage(response, 4096);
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
