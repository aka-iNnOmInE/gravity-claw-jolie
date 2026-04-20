/**
 * EUC MIGRATION TRANSPARENCY AUDIT (V1.2 - SOVEREIGN EDITION)
 * Reads all configuration from scripts/channel_manifest.json.
 */
const DB = require('C:/Users/heinz/Desktop/Gravity Claw/node_modules/better-sqlite3');
const fs = require('fs');
const db = new DB('C:/Users/heinz/Desktop/Gravity Claw/save/group_logs.sqlite');

// SOVEREIGN SOURCE OF TRUTH
const manifest = JSON.parse(fs.readFileSync('C:/Users/heinz/Desktop/Gravity Claw/scripts/channel_manifest.json', 'utf8'));

console.log("=========================================");
console.log("   EUC FORENSIC MIGRATION AUDIT (V1.2)   ");
console.log("=========================================\n");

try {
    for (const channel of manifest.channels) {
        console.log(`Auditing ${channel.name} (${channel.id})...`);
        
        const audit = db.prepare(`
            SELECT 
                COUNT(*) as total_topics,
                SUM(CASE WHEN s.last_processed_timestamp >= t.max_ts THEN 1 ELSE 0 END) as finished_topics,
                SUM(t.topic_msg_count) as total_msgs
            FROM (
                SELECT 
                    IFNULL(topic_id, 'general') as tid, 
                    MAX(timestamp) as max_ts,
                    COUNT(*) as topic_msg_count
                FROM group_logs 
                WHERE chat_id = ? AND text NOT LIKE '[Media/Other]%'
                GROUP BY tid
            ) t
            LEFT JOIN migration_state s ON s.chat_id = ? AND IFNULL(s.topic_id, 'general') = t.tid
        `).get(channel.id, channel.id);

        const total = audit.total_topics || 0;
        const finished = audit.finished_topics || 0;
        const totalMsgs = audit.total_msgs || 0;
        const percent = total > 0 ? (finished / total * 100).toFixed(1) : "0.0";

        console.log(` - Threads Gesamt:     ${total}`);
        console.log(` - Threads Erledigt:   ${finished}`);
        console.log(` - Nachrichten Archiv: ${totalMsgs}`);
        console.log(` - Status:             ${percent}% ${finished >= total && total > 0 ? '✅ VOLLSTÄNDIG' : '⏳ IN ARBEIT'}`);
        console.log("-----------------------------------------");
    }
} catch (e) {
    console.error('Audit failed:', e.message);
} finally {
    db.close();
}
