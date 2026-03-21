
import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'));

try {
    console.log("--- RogerEUC PEV Tech Talk - TODAY'S MESSAGES ---");
    const rows = db.prepare(`
        SELECT count(*) as count
        FROM group_logs 
        WHERE chat_title = 'RogerEUC PEV Tech Talk' AND timestamp >= date('now')
    `).all();
    console.log(`Total messages today: ${rows[0].count}`);

    const sample = db.prepare(`
        SELECT user_name, text, timestamp 
        FROM group_logs 
        WHERE chat_title = 'RogerEUC PEV Tech Talk' AND timestamp >= date('now')
        ORDER BY timestamp DESC
        LIMIT 20
    `).all();
    sample.forEach(r => console.log(`[${r.timestamp}] ${r.user_name}: ${r.text.slice(0, 70)}...`));

} catch (err) {
    console.error("Search failed:", err);
} finally {
    db.close();
}
