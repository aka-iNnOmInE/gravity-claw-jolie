import Database from "better-sqlite3";
import path from "path";

const logDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
const sId = '-1001323459693';
const states = logDb.prepare(`SELECT * FROM migration_state WHERE chat_id = ?`).all(sId);
console.log("Migration State Raw:", JSON.stringify(states, null, 2));
logDb.close();
