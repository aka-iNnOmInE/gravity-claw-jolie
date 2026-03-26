import Database from 'better-sqlite3';
const db = new Database('save/scheduler.sqlite');
const tasks = db.prepare('SELECT * FROM scheduled_tasks').all();
console.log(JSON.stringify(tasks, null, 2));
db.close();
