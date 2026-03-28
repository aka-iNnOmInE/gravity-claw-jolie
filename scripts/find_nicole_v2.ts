import sqlite3 from 'better-sqlite3';

const db = sqlite3('save/group_logs.sqlite');
const results = db.prepare("SELECT DISTINCT user_name FROM group_logs WHERE user_name LIKE '%Nicole%'").all();
console.log(JSON.stringify(results));
db.close();
