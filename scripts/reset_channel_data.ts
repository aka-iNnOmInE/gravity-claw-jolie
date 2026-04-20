import Database from 'better-sqlite3';
import path from 'path';

const MEMORY_DB_PATH = path.join(process.cwd(), 'save', 'memory.sqlite');
const LOGS_DB_PATH = path.join(process.cwd(), 'save', 'group_logs.sqlite');

const TARGET_CHAT_ID = "-1001902304481"; // EUC Tires chat

async function resetChannel() {
    console.log(`🛡️ [RESET] Starting surgical cleanup for chat: ${TARGET_CHAT_ID}...`);
    
    const memDb = new Database(MEMORY_DB_PATH);
    const logsDb = new Database(LOGS_DB_PATH);

    try {
        // 1. Delete facts (EUC-Wiki data)
        const factResult = memDb.prepare('DELETE FROM user_facts WHERE source_chat_id = ?').run(TARGET_CHAT_ID);
        console.log(`   ✅ Deleted ${factResult.changes} facts from user_facts.`);

        // 2. Delete logs (Source messages)
        const logResult = logsDb.prepare('DELETE FROM group_logs WHERE chat_id = ?').run(TARGET_CHAT_ID);
        console.log(`   ✅ Deleted ${logResult.changes} messages from group_logs.`);

        // 3. Reset migration checkpoint
        const migResult = logsDb.prepare('DELETE FROM migration_state WHERE chat_id = ?').run(TARGET_CHAT_ID);
        console.log(`   ✅ Reset migration checkpoint for this channel.`);

        // 4. Reset backfill job status to allow re-chronicling
        const jobResult = logsDb.prepare("UPDATE backfill_jobs SET status = 'idle', oldest_msg_id = 0 WHERE chat_id = ?").run(TARGET_CHAT_ID);
        console.log(`   ✅ Reset backfill job status.`);

        console.log(`\n🏆 [RESET] Channel ${TARGET_CHAT_ID} is now clean. Ready for high-fidelity re-sync.`);

    } catch (err) {
        console.error('❌ [RESET] Fatal error during cleanup:', err);
    } finally {
        memDb.close();
        logsDb.close();
    }
}

resetChannel().catch(err => console.error(err));
