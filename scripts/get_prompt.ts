import Database from "better-sqlite3";
import * as path from "path";

const db = new Database(path.join(process.cwd(), "save", "scheduler.sqlite"));
const task = db.prepare('SELECT prompt FROM scheduled_tasks WHERE name = ?').get('Telegram Newsletter');

if (task) {
    console.log("--- PROMPT START ---");
    console.log((task as any).prompt);
    console.log("--- PROMPT END ---");
} else {
    console.log("❌ Task not found.");
}

db.close();
