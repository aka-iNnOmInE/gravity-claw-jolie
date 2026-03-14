
// ─── Access Group Chat Tool ─────────────────────────────────────────────────
// Allows proactive searching and reading of linked Telegram group logs.

import { getActiveGroups, getRecentGroupMessages, getChatLoggerDB } from "../chat_logger.js";

export const accessGroupChatTool = {
    name: "access_group_chat",
    description: 
        "Searches or reads recent messages from logged Telegram group chats. " +
        "Use this PROACTIVELY when the user gives hints like 'Check the chat' or asks about topics likely discussed in groups (e.g., EUC, rankings, links). " +
        "Can perform keyword searches across all groups if no chat_id is provided.",
    inputSchema: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "Optional keyword to search for (e.g., 'Inmotion', 'P6', 'Link').",
            },
            chat_id: {
                type: "string",
                description: "Optional specific Telegram chat ID. If omitted, searches all groups.",
            },
            hours: {
                type: "number",
                description: "How many hours of history to fetch/search (default: 24).",
            },
        },
    },
};

export async function executeAccessGroupChat(args: any): Promise<string> {
    const { query, chat_id, hours = 24 } = args;
    const database = getChatLoggerDB();
    const safeHours = Math.min(Math.max(1, hours), 72);

    // 1. Keyword Search across all (or specific) groups
    if (query) {
        let sql = `
            SELECT chat_id, chat_title, user_name, text, timestamp 
            FROM group_logs 
            WHERE text LIKE ? AND timestamp >= datetime('now', ?)
        `;
        const params: any[] = [`%${query}%`, `-${safeHours} hours`];

        if (chat_id) {
            sql += " AND chat_id = ?";
            params.push(chat_id.toString());
        }

        sql += " ORDER BY timestamp DESC LIMIT 50";
        
        const rows = database.prepare(sql).all(...params) as any[];

        if (rows.length === 0) {
            return `No matches found for "${query}" in the group logs for the last ${safeHours} hours.`;
        }

        let response = `Found ${rows.length} matches for "${query}" in group logs:\n\n`;
        rows.forEach(r => {
            const time = new Date(r.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
            response += `[${time}] [${r.chat_title}] ${r.user_name}: ${r.text}\n`;
        });
        return response;
    }

    // 2. No query, specific chat_id -> Return transcript (like old summarize tool)
    if (chat_id) {
        const messages = getRecentGroupMessages(chat_id, safeHours);
        if (messages.length === 0) {
            return `No messages found for group ${chat_id} in the last ${safeHours} hours.`;
        }
        
        const title = messages[0].chat_title;
        let transcript = `Transcript for group "${title}" (last ${safeHours} hours):\n\n`;
        messages.slice(-100).forEach(msg => {
            const time = new Date(msg.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
            transcript += `[${time}] ${msg.user_name}: ${msg.text}\n`;
        });
        return transcript;
    }

    // 3. Neither? Return active groups
    const groups = getActiveGroups();
    if (groups.length === 0) return "No group chats recorded.";
    
    let res = "Available Group Chats (Hint: Use 'query' to search all of them):\n";
    groups.forEach(g => res += `- "${g.chat_title}" (ID: ${g.chat_id}) - ${g.message_count} messages\n`);
    return res;
}
