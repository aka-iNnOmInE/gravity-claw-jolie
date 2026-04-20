import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'));
const res = db.prepare("UPDATE backfill_jobs SET status = 'idle', oldest_msg_id = 0 WHERE chat_id = '-1001323459693'").run();
console.log(`Reset status: ${res.changes} rows updated.`);
db.close();
