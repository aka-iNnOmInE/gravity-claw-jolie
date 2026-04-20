import Database from "better-sqlite3";
import path from "path";

const memoryDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
const logsDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));

try {
    const factStats = memoryDb.prepare("SELECT status, COUNT(*) as count FROM user_facts GROUP BY status").all();
    console.log("Memory Facts Stats:", factStats);

    const migrationState = logsDb.prepare("SELECT * FROM migration_state").all();
    console.log("Migration State:", migrationState);

    const auditStats = logsDb.prepare("SELECT SUM(facts_added) as total_added FROM migration_audit").get();
    console.log("Migration Audit Total Added:", auditStats);

    const latestFacts = memoryDb.prepare("SELECT created_at, fact FROM user_facts ORDER BY created_at DESC LIMIT 5").all();
    console.log("Latest 5 Facts:", latestFacts);

} catch (err) {
    console.error("Error checking databases:", err);
} finally {
    memoryDb.close();
    logsDb.close();
}
