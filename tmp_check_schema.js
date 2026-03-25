import Database from 'better-sqlite3';
const db = new Database('c:/Users/heinz/Desktop/Gravity Claw/save/chat_logger.sqlite');
const tableInfo = db.prepare("PRAGMA table_info(messages)").all();
console.log(JSON.stringify(tableInfo, null, 2));
db.close();
