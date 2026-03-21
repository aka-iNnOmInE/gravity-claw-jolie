
import Database from 'better-sqlite3';
import * as path from 'path';

const DB_PATH = path.join(process.cwd(), 'save', 'scheduler.sqlite');
const db = new Database(DB_PATH);
const tasks = db.prepare('SELECT * FROM scheduled_tasks').all();
console.log(JSON.stringify(tasks, null, 2));
db.close();
