import Database from "better-sqlite3";
import * as path from "path";
import * as fs from "fs";

/**
 * DNA-Correction Script (v6.1 - Bulletproof)
 * Erases "Unknown Group" entries from history by mapping them to known titles.
 */

const DB_PATH = path.join(process.cwd(), "save", "group_logs.sqlite");

// Hardcoded Master Mapping (Singular Truth)
const mappings: Record<string, string> = {
    "-1001323459693": "RogerEUC PEV Tech Talk",
    "-1001288863670": "EUC Tires chat",
    "-1002420417981": "EUC AT",
    "-1002127264871": "Local EUC group rides",
    "-1001780819425": "RogerEUC Announcements",
    "128886": "EUC Tires chat",       // Short ID fallback
    "128956": "EUC News",           // Short ID fallback
    "52495": "RogerEUC Media",      // Short ID fallback
    "52494": "RogerEUC Tech Talk"   // Short ID fallback
};

console.log("🧬 Starting DNA-Correction (Surgical DB Update)...");

if (!fs.existsSync(DB_PATH)) {
    console.error("❌ Database not found at:", DB_PATH);
    process.exit(1);
}

const db = new Database(DB_PATH);

try {
    const totalUnknown = db.prepare("SELECT COUNT(*) as count FROM group_logs WHERE chat_title = 'Unknown Group'").get() as any;
    console.log(`📊 Found ${totalUnknown.count} entries with 'Unknown Group'.`);

    db.transaction(() => {
        for (const [id, title] of Object.entries(mappings)) {
            const result = db.prepare("UPDATE group_logs SET chat_title = ? WHERE chat_id = ? OR chat_id LIKE ?").run(title, id, `%${id}%`);
            if (result.changes > 0) {
                console.log(`  ✨ Restored: ID ${id} -> "${title}" (${result.changes} rows updated)`);
            }
        }
    })();

    const remaining = db.prepare("SELECT COUNT(*) as count FROM group_logs WHERE chat_title = 'Unknown Group'").get() as any;
    console.log(`✅ Sanitization complete. Remaining 'Unknown Group' entries: ${remaining.count}`);

} catch (err: any) {
    console.error("❌ Sanitization failed:", err.message);
    process.exit(1);
} finally {
    db.close();
}
