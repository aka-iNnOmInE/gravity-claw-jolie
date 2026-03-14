import { client } from "../bot.js";
import { config } from "../config.js";

export const sendTelegramMessageTool = {
    name: "send_telegram_message",
    description: "Sendet eine Textnachricht über Telegram an den User. Nutze dies, wenn der User im Web-Interface bittet, ihm etwas (wie Links, Adressen oder Zusammenfassungen) 'auf das Handy' oder 'per Telegram' zu schicken.",
    inputSchema: {
        type: "object",
        properties: {
            text: {
                type: "string",
                description: "Der Inhalt der Nachricht, die an Telegram gesendet werden soll.",
            },
            userId: {
                type: "number",
                description: "Optional: Die numerische User-ID. Falls nicht angegeben, wird der Hauptnutzer verwendet.",
            },
        },
        required: ["text"],
    },
};

export async function executeSendTelegramMessage(args: any): Promise<string> {
    const text = args.text;
    const userIdArg = args.userId;
    
    // Default to the first allowed user if no ID is provided
    const targetUserId = userIdArg || Array.from(config.allowedUserIds)[0];

    if (!targetUserId) {
        return "❌ Error: No target user ID found. Please specify a userId or ensure an allowed user is configured.";
    }

    if (!client || !client.connected) {
        return "❌ Error: Telegram client is not connected.";
    }

    try {
        await client.sendMessage(targetUserId, { message: text });
        return `✅ Message successfully sent to Telegram user ${targetUserId}.`;
    } catch (error: any) {
        console.error("❌ Failed to send Telegram message:", error);
        return `❌ Error sending message: ${error.message}`;
    }
}
