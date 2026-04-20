import Database from 'better-sqlite3';

const MEMORY_DB_PATH = 'save/memory.sqlite';
const LOGS_DB_PATH = 'save/group_logs.sqlite';

const TARGETS = [
    { id: "-1001323459693", name: "EUC AT" },
    { id: "-1001902304481", name: "EUC Tires chat" },
    { id: "-1002420417981", name: "Local EUC group rides" },
    { id: "-1002127264871", name: "RogerEUC PEV Tech Talk" }
];

function masterReset() {
    console.log('🛡️ [MASTER-RESET] Starting Sovereign Archive Purge...');
    
    const memDb = new Database(MEMORY_DB_PATH);
    const logsDb = new Database(LOGS_DB_PATH);

    for (const target of TARGETS) {
        console.log(`\n🧹 Processing ${target.name} (${target.id})...`);
        
        const facts = memDb.prepare('DELETE FROM user_facts WHERE source_chat_id = ?').run(target.id);
        const logs = logsDb.prepare('DELETE FROM group_logs WHERE chat_id = ?').run(target.id);
        const mig = logsDb.prepare('DELETE FROM migration_state WHERE chat_id = ?').run(target.id);
        const job = logsDb.prepare("UPDATE backfill_jobs SET status = 'idle', oldest_msg_id = 0 WHERE chat_id = ?").run(target.id);

        console.log(`   ✅ Deleted ${facts.changes} facts.`);
        console.log(`   ✅ Deleted ${logs.changes} messages.`);
        console.log(`   ✅ Reset migration & backfill state.`);
    }

    memDb.close();
    logsDb.close();
    console.log('\n🏆 [MASTER-RESET] Archive is clean. All ID-blind data removed.');
}

masterReset();
