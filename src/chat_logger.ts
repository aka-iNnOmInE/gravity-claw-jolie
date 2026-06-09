// ─── Chat Logger ─────────────────────────────────────────────────────────────
// Stores Telegram group messages in a SQLite database for later summarization.

import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";
import { Api } from "telegram";

const SAVE_DIR = process.env.SAVE_DIR || path.join(process.cwd(), "save");
const DB_PATH = path.join(SAVE_DIR, "group_logs.sqlite");

// ─── Database Initialization ─────────────────────────────────────────────────

let db: Database.Database;

export function getChatLoggerDB(): Database.Database {
    if (!db) {
        if (!fs.existsSync(SAVE_DIR)) {
            fs.mkdirSync(SAVE_DIR, { recursive: true });
        }

        db = new Database(DB_PATH, { timeout: 5000 });
        db.pragma("journal_mode = WAL");

        db.exec(`
            CREATE TABLE IF NOT EXISTS group_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT NOT NULL,
                chat_title TEXT NOT NULL,
                user_id INTEGER, -- [V15.2.3] Added to match Private Chat standard
                user_name TEXT NOT NULL,
                text TEXT NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                msg_id TEXT,
                topic_id TEXT,
                metadata TEXT
            );
        `);

        // Create an index for faster queries by chat
        db.exec(`
            CREATE INDEX IF NOT EXISTS idx_group_logs_chat_id ON group_logs(chat_id);
            CREATE INDEX IF NOT EXISTS idx_group_logs_timestamp ON group_logs(timestamp);
            CREATE INDEX IF NOT EXISTS idx_group_logs_msg_id ON group_logs(msg_id);
            CREATE INDEX IF NOT EXISTS idx_group_logs_topic_id ON group_logs(topic_id);
            CREATE INDEX IF NOT EXISTS idx_group_logs_migration ON group_logs(chat_id, topic_id, timestamp);
        `);

        db.exec(`
            CREATE TABLE IF NOT EXISTS backfill_jobs (
                chat_id TEXT PRIMARY KEY,
                chat_title TEXT,
                oldest_msg_id INTEGER,
                target_date DATETIME,
                status TEXT DEFAULT 'idle'
            );
        `);

        db.exec(`
            CREATE TABLE IF NOT EXISTS topic_names (
                chat_id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                topic_title TEXT NOT NULL,
                last_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (chat_id, topic_id)
            );
        `);

        db.exec(`
            CREATE TABLE IF NOT EXISTS newsletter_fragments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                start_time DATETIME NOT NULL,
                end_time DATETIME NOT NULL,
                content TEXT NOT NULL,
                topics TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // 🛡️ [V11.2] Sovereign Migration Control
        db.exec(`
            CREATE TABLE IF NOT EXISTS migration_state (
                chat_id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                last_processed_timestamp DATETIME,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (chat_id, topic_id)
            );
        `);

        db.exec(`
            CREATE TABLE IF NOT EXISTS migration_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT,
                topic_id TEXT,
                batch_start DATETIME,
                batch_end DATETIME,
                model_id TEXT,
                facts_added INTEGER,
                facts_updated INTEGER,
                facts_deleted INTEGER,
                facts_conflicted INTEGER,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);

        // 🛡️ [V17.1] NULL-user_id Hot-Fix (Ensuring columns exist)
        try { db.exec("ALTER TABLE group_logs ADD COLUMN metadata TEXT"); } catch {}
        try { db.exec("ALTER TABLE group_logs ADD COLUMN user_id INTEGER"); } catch {}

        console.log("  🗂️ Group chat logger initialized:", DB_PATH);
    }
    return db;
}

/**
 * Identifies the type of media or action in a message and returns a descriptive text.
 * [V12.5] Support for Polls and Service Actions for migration quality.
 */
export function identifyMedia(message: any): string {
    // [V18.1 FIX] Prioritize any available text/caption to avoid data loss
    const content = message.text || message.message || message.caption || "";
    if (content.trim().length > 0) return content;

    // 📊 Poll handling
    if (message.media && (message.media.className === 'MessageMediaPoll' || message.media instanceof Api.MessageMediaPoll)) {
        const poll = (message.media as any).poll;
        const results = (message.media as any).results;
        let text = `[POLL] Frage: ${poll.question}`;
        if (poll.answers) {
            text += ` | Optionen: ` + poll.answers.map((a: any) => a.text).join(", ");
        }
        if (results && results.results) {
            text += ` | Stand: ` + results.results.map((r: any, i: number) => {
                const answer = poll.answers[i];
                return `${answer ? answer.text : 'Option ' + (i+1)}: ${r.count} Stimmen`;
            }).join(", ");
        }
        return text;
    }

    // ⚡ Service Actions (e.g. Group Events, Title Changes)
    if (message.action) {
        const action = message.action;
        const type = action.className || (action.constructor ? action.constructor.name : "Unbekannte Aktion");
        
        // Specialized action descriptions
        if (type === "MessageActionChatEditTitle") return `[ACTION] Gruppentitel geändert zu: ${action.title}`;
        if (type === "MessageActionChatAddUser") return `[ACTION] Benutzer zur Gruppe hinzugefügt`;
        if (type === "MessageActionChatDeleteUser") return `[ACTION] Benutzer aus Gruppe entfernt`;
        if (type === "MessageActionChatCreate") return `[ACTION] Gruppe erstellt: ${action.title}`;
        
        return `[ACTION] ${type}`;
    }

    return "[Media/Other]";
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface GroupMessage {
    id?: number;
    chat_id: string;
    chat_title: string;
    user_id?: number; // [V15.2.3]
    user_name: string;
    text: string;
    timestamp?: string;
    topic_id?: string;
    topic_title?: string;
    metadata?: string;
}

/**
 * Log a message from a group chat.
 */
export function logGroupMessage(chatId: string | number, chatTitle: string, userName: string, text: string, timestamp?: string, msgId?: string | number, topicId?: string | number, metadata?: string, userId?: number): void {
    const database = getChatLoggerDB();

    if (timestamp) {
        database.prepare(`
            INSERT INTO group_logs (chat_id, chat_title, user_id, user_name, text, timestamp, msg_id, topic_id, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(chatId.toString(), chatTitle, userId || null, userName, text, timestamp, msgId?.toString() || null, topicId?.toString() || null, metadata || null);
    } else {
        database.prepare(`
            INSERT INTO group_logs (chat_id, chat_title, user_id, user_name, text, msg_id, topic_id, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(chatId.toString(), chatTitle, userId || null, userName, text, msgId?.toString() || null, topicId?.toString() || null, metadata || null);
    }
}

/**
 * Retrieve messages for a specific group from the last X hours relative to 'until'.
 */
export function getRecentGroupMessages(chatId: string | number, hours: number = 24, until?: Date | string): GroupMessage[] {
    const database = getChatLoggerDB();
    const untilStr = until ? (until instanceof Date ? until.toISOString() : until) : "now";
    const rows = database.prepare(`
        SELECT l.id, l.chat_id, l.chat_title, l.user_name, l.text, l.timestamp, l.topic_id, t.topic_title
        FROM group_logs l
        LEFT JOIN topic_names t ON l.chat_id = t.chat_id AND l.topic_id = t.topic_id
        WHERE l.chat_id = ? AND l.timestamp >= datetime(?, ?) AND l.timestamp <= datetime(?)
        ORDER BY l.timestamp ASC
    `).all(chatId.toString(), untilStr, `-${hours} hours`, untilStr) as GroupMessage[];

    return rows;
}

/**
 * Save or update a human-readable name for a topic.
 */
export function saveTopicName(chatId: string | number, topicId: string | number, topicTitle: string): void {
    const database = getChatLoggerDB();
    database.prepare(`
        INSERT INTO topic_names (chat_id, topic_id, topic_title, last_seen)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(chat_id, topic_id) DO UPDATE SET 
            topic_title = excluded.topic_title,
            last_seen = CURRENT_TIMESTAMP
    `).run(chatId.toString(), topicId.toString(), topicTitle);
}

/**
 * Get the title for a topic if known.
 */
export function getTopicName(chatId: string | number, topicId: string | number): string | null {
    const database = getChatLoggerDB();
    const row = database.prepare(`
        SELECT topic_title FROM topic_names WHERE chat_id = ? AND topic_id = ?
    `).get(chatId.toString(), topicId.toString()) as { topic_title: string } | undefined;
    return row?.topic_title || null;
}

/**
 * 🛡️ [V11.2] Get the last processed timestamp for a migration topic.
 */
export function getMigrationState(chatId: string | number, topicId: string | number): string | null {
    const database = getChatLoggerDB();
    const row = database.prepare(`
        SELECT last_processed_timestamp FROM migration_state WHERE chat_id = ? AND topic_id = ?
    `).get(chatId.toString(), topicId.toString()) as { last_processed_timestamp: string } | undefined;
    return row?.last_processed_timestamp || null;
}

/**
 * 🛡️ [V11.2] Update the migration checkpoint. (v15.2 Upgrade: ensures persistence)
 */
export function setMigrationState(chatId: string | number, topicId: string | number, timestamp: string): void {
    const database = getChatLoggerDB();
    database.prepare(`
        INSERT INTO migration_state (chat_id, topic_id, last_processed_timestamp, updated_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(chat_id, topic_id) DO UPDATE SET 
            last_processed_timestamp = excluded.last_processed_timestamp,
            updated_at = CURRENT_TIMESTAMP
    `).run(chatId.toString(), topicId.toString(), timestamp);
}

/**
 * 🛡️ [V15.2.3] Emergency Reset for architectural upgrades
 */
export function resetMigrationState(chatId: string | number, topicId: string | number): void {
    const database = getChatLoggerDB();
    database.prepare(`DELETE FROM migration_state WHERE chat_id = ? AND topic_id = ?`).run(chatId.toString(), topicId.toString());
}

/**
 * 🛡️ [V11.2] Log a migration audit entry.
 */
export function logMigrationAudit(audit: { 
    chat_id: string; 
    topic_id: string; 
    batch_start: string; 
    batch_end: string; 
    model_id: string;
    added: number;
    updated: number;
    deleted: number;
    conflicted: number;
}): void {
    const database = getChatLoggerDB();
    database.prepare(`
        INSERT INTO migration_audit (chat_id, topic_id, batch_start, batch_end, model_id, facts_added, facts_updated, facts_deleted, facts_conflicted)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        audit.chat_id, 
        audit.topic_id, 
        audit.batch_start, 
        audit.batch_end, 
        audit.model_id, 
        audit.added, 
        audit.updated, 
        audit.deleted, 
        audit.conflicted
    );
}

/**
 * Retrieves messages for a specific chat within an absolute time range.
 */
export function getGroupMessagesForRange(chatId: string | number, startTime: number, endTime: number): GroupMessage[] {
    const database = getChatLoggerDB();
    const startIso = new Date(startTime).toISOString();
    const endIso = new Date(endTime).toISOString();
    return database.prepare(`
        SELECT id, chat_id, chat_title, user_name, text, timestamp, topic_id
        FROM group_logs
        WHERE chat_id = ? AND timestamp >= ? AND timestamp <= ?
        ORDER BY timestamp ASC
    `).all(chatId.toString(), startIso, endIso) as GroupMessage[];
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
 * Get message counts for all groups in the last X hours relative to 'until'.
 */
export function getGroupMetrics(hours: number = 24, until?: Date | string): { chat_id: string; chat_title: string; count: number }[] {
    const database = getChatLoggerDB();
    const untilStr = until ? (until instanceof Date ? until.toISOString() : until) : "now";
    return database.prepare(`
        SELECT chat_id, chat_title, COUNT(*) as count
        FROM group_logs
        WHERE timestamp >= datetime(?, ?) AND timestamp <= datetime(?)
        GROUP BY chat_id
        ORDER BY count DESC
    `).all(untilStr, `-${hours} hours`, untilStr) as { chat_id: string; chat_title: string; count: number }[];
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
/**
 * Get the latest message timestamp and ID for a specific chat.
 */
export function getLastMessageInfo(chatId: string | number): { timestamp: string | null, msg_id: string | null } {
    const database = getChatLoggerDB();
    const row = database.prepare(`
        SELECT timestamp, msg_id
        FROM group_logs
        WHERE chat_id = ?
        ORDER BY timestamp DESC
        LIMIT 1;
    `).get(chatId.toString()) as { timestamp: string | null, msg_id: string | null };

    return row || { timestamp: null, msg_id: null };
}

/**
 * Get the oldest message timestamp and ID for a specific chat.
 */
export function getOldestMessageInfo(chatId: string | number): { timestamp: string | null, msg_id: string | null } {
    const database = getChatLoggerDB();
    const row = database.prepare(`
        SELECT timestamp, msg_id
        FROM group_logs
        WHERE chat_id = ?
        ORDER BY timestamp ASC
        LIMIT 1;
    `).get(chatId.toString()) as { timestamp: string | null, msg_id: string | null };

    return row || { timestamp: null, msg_id: null };
}

/**
 * Check if a specific message ID is already logged for a chat.
 */
export function isMessageLogged(chatId: string | number, msgId: string | number): boolean {
    const database = getChatLoggerDB();
    const row = database.prepare(`
        SELECT id FROM group_logs WHERE chat_id = ? AND msg_id = ? LIMIT 1
    `).get(chatId.toString(), msgId.toString());
    return !!row;
}

/**
 * Save a newsletter fragment.
 */
export function saveNewsletterFragment(startTime: string, endTime: string, content: string, topics: string[]): void {
    const database = getChatLoggerDB();
    database.prepare(`
        INSERT INTO newsletter_fragments (start_time, end_time, content, topics)
        VALUES (?, ?, ?, ?)
    `).run(startTime, endTime, content, JSON.stringify(topics));
}

/**
 * Get newsletter fragments for a specific time range.
 */
export function getNewsletterFragments(since: string): { start_time: string, end_time: string, content: string, topics: string }[] {
    const database = getChatLoggerDB();
    return database.prepare(`
        SELECT start_time, end_time, content, topics
        FROM newsletter_fragments
        WHERE start_time >= ?
        ORDER BY start_time ASC
    `).all(since) as any[];
}
