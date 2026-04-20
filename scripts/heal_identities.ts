import Database from 'better-sqlite3';
import path from 'path';
import * as fs from 'fs';

const MEMORY_DB_PATH = path.join(process.cwd(), 'save', 'memory.sqlite');
const LOGS_DB_PATH = path.join(process.cwd(), 'save', 'group_logs.sqlite');

async function healIdentities() {
    console.log('🛡️ [HEAL] Starting Identity Synchronization (v15.2.2)...');
    
    if (!fs.existsSync(MEMORY_DB_PATH)) {
        console.error('❌ Memory DB not found at:', MEMORY_DB_PATH);
        return;
    }
    
    const memDb = new Database(MEMORY_DB_PATH);
    const logsDb = new Database(LOGS_DB_PATH);

    // 1. Get all facts that need healing
    const facts = memDb.prepare(`
        SELECT id, user_name, source_chat_id FROM user_facts 
        WHERE user_id IS NULL OR user_id = 0
    `).all() as any[];

    console.log(`🔍 [HEAL] Found ${facts.length} facts requiring identity anchoring.`);

    let healedCount = 0;
    let failedCount = 0;

    // Cache for user mappings to speed up processing
    const userCache = new Map<string, number>();

    const updateStmt = memDb.prepare('UPDATE user_facts SET user_id = ? WHERE id = ?');

    for (const fact of facts) {
        const cacheKey = `${fact.source_chat_id}:${fact.user_name}`;
        
        let targetUid = userCache.get(cacheKey);

        if (!targetUid) {
            // Try to find the UID in group_logs
            const row = logsDb.prepare(`
                SELECT user_id FROM group_logs 
                WHERE chat_id = ? AND user_name = ? 
                LIMIT 1
            `).get(fact.source_chat_id, fact.user_name) as any;

            if (row && row.user_id) {
                targetUid = row.user_id;
                userCache.set(cacheKey, targetUid);
            }
        }

        if (targetUid) {
            updateStmt.run(targetUid, fact.id);
            healedCount++;
            if (healedCount % 500 === 0) console.log(`  ⚡ Healed ${healedCount} entries...`);
        } else {
            failedCount++;
        }
    }

    console.log(`\n✅ [HEAL] Identity Sync Complete!`);
    console.log(`   - 🏥 Healed: ${healedCount}`);
    console.log(`   - ⚠️ Remaining (unknown): ${failedCount}`);
    
    memDb.close();
    logsDb.close();
}

healIdentities().catch(err => {
    console.error('❌ [HEAL] Fatal error:', err);
});
