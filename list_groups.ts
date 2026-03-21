
import Database from "better-sqlite3";
import * as path from "path";

const DB_PATH = path.join(process.cwd(), "save", "group_logs.sqlite");
const db = new Database(DB_PATH);

const groups = db.prepare("SELECT DISTINCT chat_title, chat_id FROM group_logs;").all();
console.log(JSON.stringify(groups, null, 2));
db.close();
