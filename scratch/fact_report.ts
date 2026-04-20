import Database from "better-sqlite3";
import path from "path";

const memDbPath = path.join(process.cwd(), "save", "memory.sqlite");
const db = new Database(memDbPath);

console.log("\n📊 [MIGRATION-AUDIT] Facts Extracted in Current Session:");

const totalStats = db.prepare(`
    SELECT category, COUNT(*) as cnt 
    FROM user_facts 
    WHERE created_at > datetime('now', '-15 minutes')
    GROUP BY category
    ORDER BY cnt DESC
`).all() as any[];

let grandTotal = 0;
totalStats.forEach(s => {
    console.log(`   - ${s.category.padEnd(12)}: ${s.cnt}`);
    grandTotal += s.cnt;
});

console.log(`\n✨ Grand Total: ${grandTotal} facts recovered from 2024 history.`);

console.log("\n📝 Recent Fact Samples:");
const samples = db.prepare(`
    SELECT user_name, fact 
    FROM user_facts 
    WHERE created_at > datetime('now', '-15 minutes')
    ORDER BY created_at DESC LIMIT 5
`).all() as any[];

samples.forEach(f => {
    console.log(`   [${f.user_name}] ${f.fact}`);
});

db.close();
