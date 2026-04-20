import sqlite3 from 'better-sqlite3';
const db = new sqlite3('save/group_logs.sqlite');
const chatId = '-1001323459693'; // EUC AT

const stats = db.prepare('SELECT COUNT(*) as total, MIN(timestamp) as start, MAX(timestamp) as end FROM group_logs WHERE chat_id = ?').get(chatId);
const state = db.prepare('SELECT COUNT(*) as topics, MIN(last_processed_timestamp) as min_proc, MAX(last_processed_timestamp) as max_proc FROM migration_state WHERE chat_id = ?').get(chatId);

console.log('--- EUC AT MIGRATION AUDIT ---');
console.log('Total Messages in Logs:', stats.total);
console.log('First Message Date:', stats.start);
console.log('Last Message Date:', stats.end);
console.log('Topics Processed:', state.topics);
console.log('Earliest Checkpoint:', state.min_proc);
console.log('Latest Checkpoint:', state.max_proc);
