import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "save", "group_logs.sqlite");
const db = new Database(dbPath);

const CHATS = [
    { id: "-1001323459693", name: "EUC AT" },
    { id: "-1002420417981", name: "Local EUC group rides" }
];

const TARGET_START = "2024-01-01T00:00:00.000Z";
const TARGET_END = "2026-04-14T06:00:00.000Z";

console.log(`\n🕵️ [FINAL-AUDIT] Checking completeness up to ${TARGET_END}\n`);

for (const chat of CHATS) {
    console.log(`--- Channel: ${chat.name} (${chat.id}) ---`);
    
    // 1. Download Range
    const logStats = db.prepare(`
        SELECT MIN(timestamp) as oldest, MAX(timestamp) as newest, COUNT(*) as total
        FROM group_logs WHERE chat_id = ?
    `).get(chat.id) as any;
    
    console.log(`📡 Downloaded: ${logStats.oldest} -> ${logStats.newest} (Total: ${logStats.total})`);
    
    const downloadComplete = logStats.oldest <= TARGET_START && logStats.newest >= TARGET_END;
    console.log(`   Status Download: ${downloadComplete ? '✅ COMPLETE' : '❌ INCOMPLETE'}`);
    if (logStats.newest < TARGET_END) console.log(`   ⚠️ Missing newer data: Need messages up to ${TARGET_END}`);
    if (logStats.oldest > TARGET_START) console.log(`   ⚠️ Missing historical data: Need back to ${TARGET_START}`);

    // 2. Migration Progress (per topic)
    const topics = db.prepare(`
        SELECT DISTINCT topic_id FROM group_logs WHERE chat_id = ? AND text != '[Media/Other]'
    `).all(chat.id) as any[];

    let migratedTopics = 0;
    for (const topicRow of topics) {
        const topicId = topicRow.topic_id || 'general';
        const state = db.prepare(`
            SELECT last_processed_timestamp FROM migration_state WHERE chat_id = ? AND topic_id = ?
        `).get(chat.id, topicId) as any;
        
        const lastProcessed = state?.last_processed_timestamp || "NEVER";
        const newestInLog = db.prepare(`
            SELECT MAX(timestamp) as ts FROM group_logs 
            WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general')) AND text != '[Media/Other]'
        `).get(chat.id, topicId, topicId) as any;
        
        const logMax = newestInLog?.ts || "N/A";
        const topicSync = lastProcessed >= logMax && lastProcessed !== "NEVER";
        
        if (topicSync) migratedTopics++;
        // else console.log(`   ⚠️ Topic ${topicId} leads: Log=${logMax}, Migrated=${lastProcessed}`);
    }

    const migrationOverallComplete = migratedTopics === topics.length && topics.length > 0;
    console.log(`🧠 Migration: ${migratedTopics}/${topics.length} topics synced.`);
    console.log(`   Status Migration: ${migrationOverallComplete ? '✅ COMPLETE' : '❌ INCOMPLETE'}\n`);
}

db.close();
