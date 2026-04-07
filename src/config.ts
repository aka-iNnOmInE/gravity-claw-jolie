import "dotenv/config";
import path from "path";

// ─── Validate & Export Config ───────────────────────────────────────────────

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        console.error(`❌ Missing required env var: ${name}`);
        console.error(`   Copy .env.example to .env and fill in your values.`);
        process.exit(1);
    }
    return value;
}

function parseIds(raw: string | undefined): Set<number> {
    if (!raw) return new Set();
    const ids = raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);

    if (ids.some(isNaN)) {
        console.error(`❌ IDs must be comma-separated numbers. Got: ${raw}`);
        process.exit(1);
    }

    return new Set(ids);
}

export const config = {
    /** Telegram MTProto API credentials (for userbot) */
    telegramApiId: Number(requireEnv("TELEGRAM_API_ID")),
    telegramApiHash: requireEnv("TELEGRAM_API_HASH"),

    /** Saved session string (empty on first run → interactive login) */
    telegramSession: process.env.TELEGRAM_SESSION_STRING || "",

    /** OpenRouter API key */
    openRouterApiKey: requireEnv("OPENROUTER_API_KEY"),

    /** Groq API Key for Whisper audio transcription */
    groqApiKey: requireEnv("GROQ_API_KEY"),

    /** Set of Telegram user IDs allowed to interact with the bot */
    allowedUserIds: parseIds(requireEnv("ALLOWED_USER_IDS")),

    /** Set of Telegram chat IDs where the bot is allowed to react (can be private or group) */
    allowedChatIds: parseIds(process.env.ALLOWED_CHAT_IDS),

    /** NEW: Groups to monitor for reading only (No unsolicited posting) */
    monitoredGroupIds: parseIds(process.env.MONITORED_GROUP_IDS),

    /** NEW: Authorized newsletter recipients */
    newsletterRecipientIds: parseIds(process.env.NEWSLETTER_RECIPIENT_IDS),

    /** Max iterations the agent loop can run before force-stopping */
    maxAgentIterations: Number(process.env.MAX_AGENT_ITERATIONS) || 15,

    /** Model to use (OpenRouter format) */
    model: process.env.OPENROUTER_MODEL || "anthropic/claude-3.5-haiku",

    /** TTS enabled by default? */
    ttsEnabledDefault: process.env.TTS_ENABLED_DEFAULT === "true",

    /** NEW: Antigravity Bridge paths */
    bridgeRequestPath: path.join(process.cwd(), "save", "audit", "bridge_request.json"),
    bridgeResponsePath: path.join(process.cwd(), "save", "audit", "bridge_response.json"),
};

// ─── Startup Diagnostics ───────────────────────────────────────────────────
console.log("  🔍 Config Loaded:");
console.log(`     API_ID:      ${config.telegramApiId ? "SET ✅" : "MISSING ❌"}`);
console.log(`     Allowed IDs: ${[...config.allowedUserIds].join(", ")}`);
console.log(`     Allowed Ch:  ${[...config.allowedChatIds].join(", ")}`);
console.log(`     Session:     ${config.telegramSession ? "SET ✅" : "MISSING (Login Required)"}`);

