import Database from "better-sqlite3";
import path from "path";

const memDbPath = path.join(process.cwd(), "save", "memory.sqlite");
const db = new Database(memDbPath);

console.log("\n🧪 [VERIFICATION] Searching for 2024 Historical Facts...");

// Specifically looking for the facts we saw in the logs earlier
const keywords = ["Firmware", "Vibration", "Pardubice", "ExtremeBull"];
const rows = [];

for (const kw of keywords) {
    const results = db.prepare(`
        SELECT user_name, fact, source_chat_id, created_at 
        FROM user_facts 
        WHERE fact LIKE ? 
        ORDER BY created_at DESC LIMIT 3
    `).all(`%${kw}%`) as any[];
    rows.push(...results);
}

if (rows.length > 0) {
    console.log(`✅ Found ${rows.length} relevant historical facts:`);
    rows.forEach(r => {
        console.log(`   - [${r.user_name}] ${r.fact} (Source: ${r.source_chat_id})`);
    });
} else {
    console.log("❌ No matching historical facts found yet. Migration might still be catching up.");
}

db.close();
