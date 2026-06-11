import Database from 'better-sqlite3';
import * as path from 'path';

const dbPath = path.join(process.cwd(), 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

const rows = db.prepare(`SELECT timestamp, chat_title, user_name, msg_id, text FROM group_logs WHERE text LIKE '%Daily Digest:%' ORDER BY timestamp DESC`).all() as any[];

console.log(`Found ${rows.length} rows.`);
rows.forEach(r => {
    console.log(`[${r.timestamp}] [${r.chat_title}] (MsgID: ${r.msg_id}): ${r.text.substring(0, 80).replace(/\n/g, ' ')}`);
});
