
const Database = require('better-sqlite3');
const path = require('path');

async function checkMigration() {
    const logsDb = new Database(path.join(process.cwd(), 'save', 'group_logs.sqlite'), { readonly: true });
    const memoryDb = new Database(path.join(process.cwd(), 'save', 'memory.sqlite'), { readonly: true });

    try {
        console.log("--- Migration State ---");
        const state = logsDb.prepare("SELECT * FROM migration_state").all();
        console.table(state);

        console.log("\n--- Migration Audit Summary ---");
        const audit = logsDb.prepare("SELECT COUNT(*) as batches, SUM(facts_added) as total_facts, MAX(batch_end) as latest_processed FROM migration_audit").get();
        console.log(JSON.stringify(audit, null, 2));

        console.log("\n--- Fact DB Summary ---");
        const factCount = memoryDb.prepare("SELECT COUNT(*) as count FROM user_facts").get();
        console.log(`User Facts in Memory: ${factCount.count}`);

        console.log("\n--- Latest Messages in Logs ---");
        const latestMsg = logsDb.prepare("SELECT MAX(timestamp) as latest FROM group_logs WHERE chat_id = '-1002420417981'").get();
        console.log(`Latest Chat Message: ${latestMsg.latest}`);
        
    } catch (err) {
        console.error("Error:", err.message);
    } finally {
        logsDb.close();
        memoryDb.close();
    }
}

checkMigration();
