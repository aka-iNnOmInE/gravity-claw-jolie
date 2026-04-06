import Database from "better-sqlite3";
import path from "path";
const db = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
const r = db.prepare(`DELETE FROM user_facts WHERE user_name = 'Community-Gehirn'`).run();
console.log(`Deleted ${r.changes} generic Community-Gehirn facts`);
db.close();
