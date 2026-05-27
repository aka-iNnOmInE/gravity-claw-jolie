import Database from "better-sqlite3";
import * as path from "path";

const DB_PATH = path.join(process.cwd(), "save", "memory.sqlite");
const db = new Database(DB_PATH);

const rows = db.prepare(`SELECT id, text FROM memories WHERE text LIKE '%Stefan findet das Gewicht von 50%'`).all();
console.log(rows);
