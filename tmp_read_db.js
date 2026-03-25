import Database from 'better-sqlite3';
import fs from 'fs';
const db = new Database('c:/Users/heinz/Desktop/Gravity Claw/save/scheduler.sqlite');
const row = db.prepare('SELECT prompt FROM scheduled_tasks WHERE id = 17').get();
fs.writeFileSync('c:/Users/heinz/Desktop/Gravity Claw/tmp_prompt.txt', row.prompt);
db.close();
