import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'save', 'scheduler.sqlite');
const db = new Database(dbPath);
const tasks = db.prepare('SELECT id, name, cron_expr, is_active FROM scheduled_tasks').all();
tasks.forEach(task => {
    console.log(`Task #${task.id}: ${task.name} | Cron: ${task.cron_expr} | Active: ${task.is_active}`);
});
db.close();
process.exit(0);
