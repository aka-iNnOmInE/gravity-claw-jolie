
import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'));

try {
    console.log("--- SEARCHING EUC AT CHAT FOR LINKS (TODAY) ---");
    const rows = db.prepare(`
        SELECT chat_title, user_name, text, timestamp 
        FROM group_logs 
        WHERE chat_title = 'EUC AT' AND text LIKE '%http%'
        ORDER BY timestamp DESC
        LIMIT 20
    `).all();

    rows.forEach(row => {
        console.log(`[${row.timestamp}] ${row.user_name}: ${row.text}`);
    });

} catch (err) {
    console.error("Search failed:", err);
} finally {
    db.close();
}
