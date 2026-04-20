import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

const TARGET_ID = "-1001902304481";
const count = db.prepare(`SELECT COUNT(*) as cnt FROM user_facts WHERE source_chat_id = ?`).get(TARGET_ID) as { cnt: number };
console.log(`📊 [STATUS] Total facts in memory for Tire Chat: ${count.cnt}`);

console.log("\n👀 [PEEK] Latest extracted technical facts:");

const rows = db.prepare(`
    SELECT user_name, fact, category, created_at 
    FROM user_facts 
    WHERE source_chat_id = ?
    ORDER BY created_at DESC 
    LIMIT 20
`).all(TARGET_ID) as any[];

if (rows.length > 0) {
    rows.forEach(r => {
        console.log(`   - [${r.category}] [${r.user_name}] ${r.fact} (${r.created_at})`);
    });
} else {
    console.log("⏳ No new facts found yet. Migration is likely still in the first batch analysis.");
}

db.close();
