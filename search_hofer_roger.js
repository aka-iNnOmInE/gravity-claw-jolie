
import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'));

try {
    console.log("--- HOFER SEARCH ---");
    const hofer = db.prepare("SELECT user_name, text, timestamp, chat_title FROM group_logs WHERE text LIKE '%Hofer%' COLLATE NOCASE ORDER BY timestamp DESC LIMIT 10").all();
    hofer.forEach(h => console.log(`[${h.timestamp}] [${h.chat_title}] ${h.user_name}: ${h.text}`));

    console.log("\n--- ROGER SEARCH ---");
    const roger = db.prepare("SELECT user_name, text, timestamp, chat_title FROM group_logs WHERE text LIKE '%Roger%' COLLATE NOCASE ORDER BY timestamp DESC LIMIT 10").all();
    roger.forEach(r => console.log(`[${r.timestamp}] [${r.chat_title}] ${r.user_name}: ${r.text}`));

} catch (err) {
    console.error("Search failed:", err);
} finally {
    db.close();
}
