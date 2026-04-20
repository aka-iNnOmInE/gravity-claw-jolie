import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'));
const res = db.prepare("UPDATE migration_state SET last_processed_timestamp = '2024-04-01T00:00:00.000Z' WHERE chat_id = '-1001323459693' AND topic_id = 'general'").run();
console.log(`Reset migration state: ${res.changes} rows updated.`);
db.close();
