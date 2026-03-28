import { client } from "../bot.js";
import { config } from "../config.js";

export const sendTelegramMessageTool = {
    name: "send_telegram_message",
    description: "Sendet eine Textnachricht über Telegram an einen User oder eine Gruppe. Nutze dies, wenn der User bittet, etwas in eine andere Gruppe zu posten oder 'per Telegram' zu schicken.",
    inputSchema: {
        type: "object",
        properties: {
            text: {
                type: "string",
                description: "Der Inhalt der Nachricht.",
            },
            chatId: {
                type: "string",
                description: "Optional: Die numerische User-ID oder Gruppen-ID (z.B. -100...). Falls nicht angegeben, wird der Hauptnutzer verwendet.",
            },
        },
        required: ["text"],
    },
};

export async function executeSendTelegramMessage(args: any): Promise<string> {
    const text = args.text;
    const chatIdArg = args.chatId;
    
    // Default to the first allowed user if no ID is provided
    const targetChatId = chatIdArg || Array.from(config.allowedUserIds)[0];

    if (!targetChatId) {
        return "❌ Error: No target chat ID found.";
    }

    if (!client || !client.connected) {
        return "❌ Error: Telegram client is not connected.";
    }

    // 🛡️ [V6.1.5] Hard Whitelist Enforcement (Sovereign Security)
    // Only allow sending to IDs explicitly listed in .env (Heinz, Office, Nicole, Julian)
    const allowedIds = new Set([
        ...Array.from(config.allowedChatIds), 
        ...Array.from(config.allowedUserIds)
    ]);

    const numericId = Number(targetChatId);
    if (!allowedIds.has(numericId)) {
        console.warn(`⚠️ [SECURITY] Blocked unauthorized send experiment to: ${targetChatId}`);
        return `❌ Security Error: Target ID ${targetChatId} is not in the whitelist (ALLOWED_CHAT_IDS/ALLOWED_USER_IDS).`;
    }

    try {
        await client.sendMessage(targetChatId, { message: text });
        return `✅ Message successfully sent to Telegram chat ${targetChatId}.`;
    } catch (error: any) {
        console.error("❌ Failed to send Telegram message:", error);
        return `❌ Error sending message: ${error.message}`;
    }
}
