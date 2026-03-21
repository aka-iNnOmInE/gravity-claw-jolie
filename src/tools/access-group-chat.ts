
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
    const allGroups = getActiveGroups();

    // 1. Specific chat_id provided -> Return transcript
    if (chat_id) {
        const messages = getRecentGroupMessages(chat_id, safeHours);
        if (messages.length === 0) {
            return `No messages found for chat_id "${chat_id}" in the last ${safeHours} hours. (Hint: Make sure the bot is a member and has logged messages).`;
        }
        
        const title = messages[0].chat_title;
        let transcript = `Transcript for group "${title}" (ID: ${chat_id}, last ${safeHours} hours):\n\n`;
        messages.slice(-100).forEach(msg => {
            const time = new Date(msg.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
            transcript += `[${time}] ${msg.user_name}: ${msg.text}\n`;
        });
        return transcript;
    }

    // 2. Query provided -> Check for Group Title match FIRST
    if (query) {
        const normalizedQuery = query.toLowerCase().trim();
        const fullMatch = allGroups.find(g => g.chat_title.toLowerCase() === normalizedQuery);
        const fuzzyMatch = fullMatch || allGroups.find(g => 
            g.chat_title.toLowerCase().includes(normalizedQuery) ||
            normalizedQuery.includes(g.chat_title.toLowerCase().replace(" chat", ""))
        );

        if (fuzzyMatch) {
            console.log(`🎯 Matched query "${query}" to group "${fuzzyMatch.chat_title}" (${fuzzyMatch.chat_id})`);
            const messages = getRecentGroupMessages(fuzzyMatch.chat_id, safeHours);
            if (messages.length > 0) {
                let transcript = `Transcript for group "${fuzzyMatch.chat_title}" (Found via name match for: "${query}", last ${safeHours} hours):\n\n`;
                messages.slice(-100).forEach(msg => {
                    const time = new Date(msg.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
                    transcript += `[${time}] ${msg.user_name}: ${msg.text}\n`;
                });
                return transcript;
            } else {
                return `Found group "${fuzzyMatch.chat_title}" (ID: ${fuzzyMatch.chat_id}) by name, but it has no messages in the last ${safeHours} hours.`;
            }
        }

        // 3. No Title match? Try Keyword Search in message text
        let sql = `
            SELECT chat_id, chat_title, user_name, text, timestamp 
            FROM group_logs 
            WHERE text LIKE ? AND timestamp >= datetime('now', ?)
        `;
        const params: any[] = [`%${query}%`, `-${safeHours} hours`];
        sql += " ORDER BY timestamp DESC LIMIT 50";
        
        const rows = database.prepare(sql).all(...params) as any[];

        if (rows.length > 0) {
            let response = `Found ${rows.length} keyword matches for "${query}" in group logs:\n\n`;
            rows.forEach(r => {
                const time = new Date(r.timestamp + "Z").toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
                response += `[${time}] [${r.chat_title}] ${r.user_name}: ${r.text}\n`;
            });
            return response;
        }

        return `No matches (neither by group name nor by message content) found for "${query}" in the last ${safeHours} hours.\n\n` + 
               "Available Groups: " + allGroups.map(g => `"${g.chat_title}"`).join(", ");
    }

    // 4. Default Fallback: List all active groups
    if (allGroups.length === 0) {
        return "No group chats have been recorded yet. The bot needs to see messages in a group first.";
    }
    
    let res = "Available Group Chats (Mention a name to see transcript, or a keyword to search content):\n";
    allGroups.forEach(g => res += `- "${g.chat_title}" (ID: ${g.chat_id}) - ${g.message_count} messages\n`);
    return res;
}
