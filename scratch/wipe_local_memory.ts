import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

console.log("\n🧹 [WIPE] Starting memory cleanup for Local EUC (-1002420417981)...");

const result = db.prepare(`DELETE FROM user_facts WHERE source_chat_id = '-1002420417981'`).run();

console.log(`✅ [WIPE] Successfully deleted ${result.changes} old facts.`);
console.log("🚀 Done. Ready for high-fidelity re-migration.");

db.close();
