const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

const chatId = '-1001323459693'; // EUC AT
const topicId = null;
const lastProcessed = '2026-05-13T19:44:59.000Z';

const topicFilter = topicId === null ? 'topic_id IS NULL' : 'topic_id = ?';
const params = topicId === null ? [chatId, lastProcessed] : [chatId, topicId, lastProcessed];

console.log(`\n--- Inspecting messages for Topic ${topicId} after ${lastProcessed} ---`);
const msgs = db.prepare(`
    SELECT user_name, text, timestamp 
    FROM group_logs 
    WHERE chat_id = ? 
    AND ${topicFilter}
    AND timestamp > ?
    ORDER BY timestamp ASC 
    LIMIT 20
`).all(...params);

console.table(msgs);

const withFilterParams = topicId === null ? [chatId, lastProcessed] : [chatId, topicId, lastProcessed];
const withFilter = db.prepare(`SELECT COUNT(*) as count FROM group_logs WHERE chat_id = ? AND ${topicFilter} AND timestamp > ? AND text NOT LIKE '[Media/Other]%'`).get(...withFilterParams);
const withoutFilter = db.prepare(`SELECT COUNT(*) as count FROM group_logs WHERE chat_id = ? AND ${topicFilter} AND timestamp > ?`).get(...withFilterParams);

console.log(`With filter: ${withFilter.count}`);
console.log(`Without filter: ${withoutFilter.count}`);

db.close();
