import Database from "better-sqlite3";
import path from "path";

const logsDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));

try {
    const range = logsDb.prepare(`
        SELECT MIN(timestamp) as start, MAX(timestamp) as end 
        FROM group_logs 
        WHERE chat_id = '-1001323459693'
    `).get();
    console.log("EUC AT Message Range:", range);

    const latestAudit = logsDb.prepare("SELECT * FROM migration_audit ORDER BY timestamp DESC LIMIT 3").all();
    console.log("Latest Migration Audits:", latestAudit);

} catch (err) {
    console.error("Error checking databases:", err);
} finally {
    logsDb.close();
}
