import sqlite3 from 'better-sqlite3';

const db = sqlite3('save/chat_logger.sqlite');
const results = db.prepare("SELECT DISTINCT user_name FROM messages WHERE user_name LIKE '%Nicole%'").all();
console.log(JSON.stringify(results));
db.close();
