const Database = require('better-sqlite3');
const db = new Database('save/scheduler.sqlite', { readonly: true });
const tasks = db.prepare('SELECT * FROM scheduled_tasks').all();
console.log(JSON.stringify(tasks, null, 2));
db.close();
