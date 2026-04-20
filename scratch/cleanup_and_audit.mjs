import Database from 'better-sqlite3';
import path from 'path';

const logDbPath = path.join(process.cwd(), 'save', 'group_logs.sqlite');
const memDbPath = path.join(process.cwd(), 'save', 'memory.sqlite');

const logDb = new Database(logDbPath);
const memDb = new Database(memDbPath);

console.log('--- DB CLEANUP START ---');

const cleanupMapping = [
    { id: '-1001323459693', title: 'EUC AT' },
    { id: '-1001288863670', title: 'EUC Tires chat' },
    { id: '-1002420417981', title: 'Local EUC group rides' },
    { id: '-1002127264871', title: 'RogerEUC PEV Tech Talk' }
];

function columnExists(db, table, column) {
    const info = db.prepare(`PRAGMA table_info(${table})`).all();
    return info.some(c => c.name === column);
}

for (const { id, title } of cleanupMapping) {
    if (columnExists(logDb, 'backfill_jobs', 'chat_title')) {
        logDb.prepare('UPDATE backfill_jobs SET chat_title = ? WHERE chat_id = ?').run(title, id);
    }
    if (columnExists(logDb, 'migration_state', 'chat_title')) {
        logDb.prepare('UPDATE migration_state SET chat_title = ? WHERE chat_id = ?').run(title, id);
    }
    if (columnExists(logDb, 'group_logs', 'chat_title')) {
        logDb.prepare('UPDATE group_logs SET chat_title = ? WHERE chat_id = ?').run(title, id);
    }
}

console.log('✅ DB Names synchronized (where columns exist).');

// 2. Audit EUC AT (-1001323459693)
console.log('\n--- AUDIT: EUC AT ---');
const eucAtId = '-1001323459693';

// Fact count
let factCount = 0;
try {
    const res = memDb.prepare('SELECT COUNT(*) as count FROM user_facts WHERE source_chat_id = ?').get(eucAtId);
    factCount = res.count;
} catch (e) {
    console.error("Fact count failed:", e.message);
}
console.log(`Facts extracted from EUC AT: ${factCount}`);

// Specific progress per topic
console.log('Migration status per topic:');
try {
    const topics = logDb.prepare('SELECT topic_id, topic_name, last_timestamp FROM migration_state WHERE chat_id = ?').all(eucAtId);
    console.table(topics);
} catch (e) {
    console.error("Migration state info failed:", e.message);
}

// Latest downloaded message
let latestMsgTs = 'None';
try {
    const res = logDb.prepare('SELECT timestamp FROM group_logs WHERE chat_id = ? ORDER BY timestamp DESC LIMIT 1').get(eucAtId);
    if (res) latestMsgTs = res.timestamp;
} catch (e) {
    console.error("Latest message query failed:", e.message);
}
console.log(`Latest downloaded message: ${latestMsgTs}`);

// Backfill Status
try {
    const res = logDb.prepare('SELECT target_date, status FROM backfill_jobs WHERE chat_id = ?').get(eucAtId);
    if (res) console.log(`Backfill Status: ${res.status} (Target: ${res.target_date})`);
} catch (e) {}

logDb.close();
memDb.close();
