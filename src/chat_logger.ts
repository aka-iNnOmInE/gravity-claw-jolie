// ─── Chat Logger ─────────────────────────────────────────────────────────────
// Stores Telegram group messages in a SQLite database for later summarization.

import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";

const SAVE_DIR = path.join(process.cwd(), "save");
const DB_PATH = path.join(SAVE_DIR, "group_logs.sqlite");

// ─── Database Initialization ─────────────────────────────────────────────────

let db: Database.Database;

export function getChatLoggerDB(): Database.Database {
    if (!db) {
        if (!fs.existsSync(SAVE_DIR)) {
            fs.mkdirSync(SAVE_DIR, { recursive: true });
        }

        db = new Database(DB_PATH);
        db.pragma("journal_mode = WAL");

        db.exec(`
            CREATE TABLE IF NOT EXISTS group_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT NOT NULL,
                chat_title TEXT NOT NULL,
                user_name TEXT NOT NULL,
                text TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // Create an index for faster queries by chat
        db.exec(`
            CREATE INDEX IF NOT EXISTS idx_group_logs_chat_id ON group_logs(chat_id);
            CREATE INDEX IF NOT EXISTS idx_group_logs_timestamp ON group_logs(timestamp);
        `);

        console.log("  🗂️ Group chat logger initialized:", DB_PATH);
    }
    return db;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface GroupMessage {
    id?: number;
    chat_id: string;
    chat_title: string;
    user_name: string;
    text: string;
    timestamp?: string;
}

/**
 * Log a message from a group chat.
 */
export function logGroupMessage(chatId: string | number, chatTitle: string, userName: string, text: string): void {
    const database = getChatLoggerDB();
    database.prepare(`
        INSERT INTO group_logs (chat_id, chat_title, user_name, text)
        VALUES (?, ?, ?, ?)
    `).run(chatId.toString(), chatTitle, userName, text);

    console.log(`  📝 Logged group message from ${userName} in "${chatTitle}"`);
}

/**
 * Retrieve messages for a specific group from the last X hours.
 */
export function getRecentGroupMessages(chatId: string | number, hours: number = 24): GroupMessage[] {
    const database = getChatLoggerDB();
    const rows = database.prepare(`
        SELECT id, chat_id, chat_title, user_name, text, timestamp
        FROM group_logs
        WHERE chat_id = ? AND timestamp >= datetime('now', ?)
        ORDER BY timestamp ASC
    `).all(chatId.toString(), `-${hours} hours`) as GroupMessage[];

    return rows;
}

/**
 * Get a list of all groups the bot has logged messages for recently.
 */
export function getActiveGroups(): { chat_id: string; chat_title: string; message_count: number }[] {
    const database = getChatLoggerDB();
    return database.prepare(`
        SELECT chat_id, chat_title, COUNT(*) as message_count
        FROM group_logs
        GROUP BY chat_id
        ORDER BY message_count DESC
    `).all() as { chat_id: string; chat_title: string; message_count: number }[];
}

/**
 * Get message counts for all groups in the last X hours.
 */
export function getGroupMetrics(hours: number = 24): { chat_id: string; chat_title: string; count: number }[] {
    const database = getChatLoggerDB();
    return database.prepare(`
        SELECT chat_id, chat_title, COUNT(*) as count
        FROM group_logs
        WHERE timestamp >= datetime('now', ?)
        GROUP BY chat_id
        ORDER BY count DESC
    `).all(`-${hours} hours`) as { chat_id: string; chat_title: string; count: number }[];
}

/**
 * Delete messages older than X days to save space.
 * Call this periodically (e.g., on startup).
 */
export function cleanupOldGroupMessages(daysToKeep: number = 7): number {
    const database = getChatLoggerDB();
    const result = database.prepare(`
        DELETE FROM group_logs
        WHERE timestamp < datetime('now', ?)
    `).run(`-${daysToKeep} days`);

    if (result.changes > 0) {
        console.log(`  🧹 Cleaned up ${result.changes} old group messages.`);
    }
    return result.changes;
}
