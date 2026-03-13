// ─── Summarize Group Tool ───────────────────────────────────────────────────
// Reads recent messages from a Telegram group and generates a summary.

import { getActiveGroups, getRecentGroupMessages } from "../chat_logger.js";

export const summarizeGroupTool = {
    name: "get_group_summary",
    description:
        "Fetches recent messages from a Telegram group chat so you can summarize them for the user. " +
        "Call this when the user asks what happened in a specific group. " +
        "If you don't know the exact chat_id, you can call it without arguments to get a list of available groups.",
    inputSchema: {
        type: "object",
        properties: {
            chat_id: {
                type: "string",
                description: "The Telegram chat ID of the group (optional). If omitted, returns a list of available groups.",
            },
            hours: {
                type: "number",
                description: "How many hours of history to fetch (default: 24, max: 72).",
            },
        },
    },
};

export async function executeSummarizeGroup(args: any): Promise<string> {
    const { chat_id, hours = 24 } = args;

    // If no chat_id provided, return a list of groups we have logs for
    if (!chat_id) {
        const groups = getActiveGroups();
        if (groups.length === 0) {
            return "No group chats are currently being logged. The bot needs to be added to a group and Privacy Mode must be disabled.";
        }
        
        let response = "Available groups:\n";
        groups.forEach(g => {
            response += `- "${g.chat_title}" (ID: ${g.chat_id}) - ${g.message_count} messages logged\n`;
        });
        response += "\nCall this tool again with one of these chat_ids to get its messages.";
        return response;
    }

    // Fetch messages for the specified group
    const safeHours = Math.min(Math.max(1, hours), 72);
    const messages = getRecentGroupMessages(chat_id, safeHours);

    if (messages.length === 0) {
        return `No messages found for group ${chat_id} in the last ${safeHours} hours.`;
    }

    const title = messages[0].chat_title;
    console.log(`  📜 Retrieved ${messages.length} messages from "${title}" for summarization.`);

    let transcript = `Transcript for group "${title}" (last ${safeHours} hours):\n\n`;
    
    // Format transcript: [HH:MM] User: Message
    // LIMIT transcript size to avoid breaking model context (max ~100 messages)
    const limitedMessages = messages.slice(-100);
    if (messages.length > 100) {
        transcript += `⚠️ (Zeige nur die letzten 100 von ${messages.length} Nachrichten)\n\n`;
    }

    limitedMessages.forEach(msg => {
        const time = new Date(msg.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
        transcript += `[${time}] ${msg.user_name}: ${msg.text}\n`;
    });

    transcript += `\n--- END OF TRANSCRIPT ---\n`;
    transcript += `INSTRUCTION FOR CLAUDE: Summarize the above transcript. Highlight key topics discussed, any decisions made, and unresolved questions. Be concise and use Markdown.`;

    return transcript;
}
