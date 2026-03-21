import Database from "better-sqlite3";
import * as path from "path";

const db = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));
const rows = db.prepare(`
    SELECT chat_title, chat_id, COUNT(*) as count 
    FROM group_logs 
    WHERE timestamp >= datetime('now', '-24 hours') 
    GROUP BY chat_id
`).all();

console.log("📊 Log Counts (Last 24h):");
rows.forEach((r: any) => {
    console.log(`- ${r.chat_title} (${r.chat_id}): ${r.count} messages`);
});

db.close();
