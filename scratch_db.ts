import Database from "better-sqlite3";
import * as path from "path";

const dbPath = path.join(process.cwd(), "save", "group_logs.sqlite");
const db = new Database(dbPath, { readonly: true });

const rows = db.prepare("SELECT chat_id, chat_title, COUNT(*) as c FROM group_logs GROUP BY chat_id").all();
console.log(rows);
db.close();
