import "dotenv/config";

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

function parseUserIds(raw: string): Set<number> {
    const ids = raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);

    if (ids.some(isNaN)) {
        console.error(`❌ ALLOWED_USER_IDS must be comma-separated numbers.`);
        process.exit(1);
    }

    if (ids.length === 0) {
        console.error(`❌ ALLOWED_USER_IDS must contain at least one user ID.`);
        process.exit(1);
    }

    return new Set(ids);
}

export const config = {
    /** Telegram bot token from @BotFather (kept for file downloads etc.) */
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",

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
    allowedUserIds: parseUserIds(requireEnv("ALLOWED_USER_IDS")),

    /** Max iterations the agent loop can run before force-stopping */
    maxAgentIterations: Number(process.env.MAX_AGENT_ITERATIONS) || 15,

    /** Model to use (OpenRouter format) */
    model: process.env.OPENROUTER_MODEL || "arcee-ai/trinity-large-preview:free",

    /** TTS enabled by default? */
    ttsEnabledDefault: process.env.TTS_ENABLED_DEFAULT === "true",
} as const;
