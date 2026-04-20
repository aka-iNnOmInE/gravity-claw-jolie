import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "save", "group_logs.sqlite");
const db = new Database(dbPath);

const chatId = "-1001323459693"; // EUC AT

console.log(`\n🔍 [DB-AUDIT] Inspecting Group Logs for Chat: ${chatId}`);

const stats = db.prepare(`
    SELECT MIN(timestamp) as oldest, MAX(timestamp) as newest, COUNT(*) as total
    FROM group_logs WHERE chat_id = ?
`).get(chatId) as any;

console.log(`📊 Message Range: ${stats.oldest} -> ${stats.newest}`);
console.log(`📈 Total downloaded messages: ${stats.total}`);

const state = db.prepare(`
    SELECT topic_id, last_timestamp FROM migration_state WHERE chat_id = ?
`).all(chatId) as any[];

console.log(`📍 Current Migration Checkpoints:`);
state.forEach(s => {
    console.log(`   - Topic ${s.topic_id || 'general'}: up to ${s.last_timestamp}`);
});

db.close();
