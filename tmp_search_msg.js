import Database from 'better-sqlite3';
const db = new Database('c:/Users/heinz/Desktop/Gravity Claw/save/chat_logger.sqlite');
const rows = db.prepare("SELECT * FROM messages WHERE text LIKE '%Idle-Sentinel%'").all();
console.log(JSON.stringify(rows, null, 2));
db.close();
