import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "save", "group_logs.sqlite");
const db = new Database(dbPath);

const info = db.prepare(`
    SELECT chat_id, chat_title, MIN(timestamp) as first_post, MAX(timestamp) as last_post, COUNT(*) as count 
    FROM group_logs 
    GROUP BY chat_id 
    ORDER BY count DESC;
`).all();

console.log(JSON.stringify(info, null, 2));
db.close();
