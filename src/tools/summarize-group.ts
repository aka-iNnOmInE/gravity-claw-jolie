// ─── Summarize Group Tool ───────────────────────────────────────────────────
// Reads recent messages from a Telegram group and generates a summary.

import { getActiveGroups, getRecentGroupMessages, getGroupMetrics } from "../chat_logger.js";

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
    const safeHours = Math.min(Math.max(1, hours), 72);

    // 1. Overview Mode: No chat_id provided -> Return activity counts for all known groups
    if (!chat_id) {
        const metrics = getGroupMetrics(safeHours);
        if (metrics.length === 0) {
            return "No activity recorded in any Telegram groups in the last 24 hours.";
        }
        let res = `Telegram Activity Overview (Last ${safeHours} hours):\n\n`;
        metrics.forEach(m => {
            res += `- "${m.chat_title}" (${m.chat_id}): ${m.count} messages\n`;
        });
        return res;
    }

    // 2. Specific Chat Mode: chat_id provided -> Return transcript for summarization
    const messages = getRecentGroupMessages(chat_id, safeHours);
    if (messages.length === 0) {
        return `No messages found for group ${chat_id} in the last ${safeHours} hours.`;
    }

    const title = messages[0]?.chat_title || `Group ${chat_id}`;
    const allText = messages.map(m => m.text).join(" ");
    const wordCount = allText.split(/\s+/).filter(w => w.length > 0).length;

    let response = `Summary for group "${title}" (ID: ${chat_id})\n`;
    response += `Activity Level: ${messages.length} messages in the last ${safeHours} hours.\n`;
    response += `Total Source Words: ${wordCount} words.\n\n`;
    response += "Key Discussions & Highlights:\n";
    
    // Pass raw messages to LLM for detailed extraction
    messages.slice(-100).forEach(msg => {
        response += `- [${msg.user_name}]: ${msg.text}\n`;
    });

    return response;
}
