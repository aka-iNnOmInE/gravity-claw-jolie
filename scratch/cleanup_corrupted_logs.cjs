const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath);

const chatId = '-1001323459693'; // EUC AT
const datePattern = '2026-05-14%';

console.log(`\n--- Lösche fehlerhafte Nachrichten für EUC AT am 14.05. ---`);

const result = db.prepare(`
    DELETE FROM group_logs 
    WHERE chat_id = ? 
    AND timestamp LIKE ? 
    AND (user_name = 'Unbekannt' OR text = '[Media/Other]')
`).run(chatId, datePattern);

console.log(`Gelöschte Datensätze: ${result.changes}`);

// Auch den Migrations-Status für General zurücksetzen, damit er die Lücke neu scannt
db.prepare(`
    UPDATE migration_state 
    SET last_processed_timestamp = '2026-05-14T00:00:00.000Z'
    WHERE chat_id = ? AND topic_id = 'general'
`).run(chatId);

console.log(`Migrations-Cursor für 'general' auf den 14.05. 00:00 zurückgesetzt.`);

db.close();
