import Database from 'better-sqlite3';
const db = new Database('c:/Users/heinz/Desktop/Gravity Claw/save/group_logs.sqlite');
console.log('--- SEARCHING group_logs ---');
const rowsLogs = db.prepare("SELECT * FROM group_logs WHERE text LIKE '%Idle-Sentinel%'").all();
console.log(JSON.stringify(rowsLogs, null, 2));

console.log('--- SEARCHING newsletter_fragments ---');
const rowsFrags = db.prepare("SELECT * FROM newsletter_fragments WHERE content LIKE '%Idle-Sentinel%'").all();
console.log(JSON.stringify(rowsFrags, null, 2));

db.close();
