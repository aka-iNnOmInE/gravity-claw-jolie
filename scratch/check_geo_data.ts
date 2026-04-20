import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

console.log("\n🔍 [GEO-CHECK] Searching for Links and Addresses in Memory...");

// Looking for maps links, generic http links, and address-typical words
const rows = db.prepare(`
    SELECT user_name, fact, category 
    FROM user_facts 
    WHERE fact LIKE '%http%' 
       OR fact LIKE '%maps%' 
       OR fact LIKE '%Str.%'
       OR fact LIKE '%Straße%'
       OR fact LIKE '%Gasse%'
       OR fact LIKE '%Platz%'
    LIMIT 20
`).all() as any[];

if (rows.length > 0) {
    console.log(`✅ Found ${rows.length} entries that might contain geographical data:`);
    rows.forEach(r => {
        console.log(`   - [${r.category}] [${r.user_name}] ${r.fact}`);
    });
} else {
    console.log("❌ No geographical links or specific addresses found in current memory.");
    console.log("⚠️ This confirms we need to 'teach' Jolie to specifically watch for these data points.");
}

db.close();
