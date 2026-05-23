const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

const chatId = '-1001323459693'; // EUC AT

console.log(`\n--- Migration State for EUC AT (${chatId}) ---`);
const states = db.prepare('SELECT topic_id, last_processed_timestamp, updated_at FROM migration_state WHERE chat_id = ?').all(chatId);
console.table(states);

console.log(`\n--- Recent Messages in group_logs for EUC AT ---`);
const msgs = db.prepare('SELECT topic_id, MAX(timestamp) as last_msg FROM group_logs WHERE chat_id = ? GROUP BY topic_id ORDER BY last_msg DESC LIMIT 10').all(chatId);
console.table(msgs);

db.close();
