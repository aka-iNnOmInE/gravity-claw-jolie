import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.resolve(process.cwd(), "save/group_logs.sqlite");
const db = new Database(DB_PATH);

console.log("🧹 Clearing newsletter_fragments table...");
db.prepare("DELETE FROM newsletter_fragments").run();
console.log("✅ Done.");
process.exit(0);
