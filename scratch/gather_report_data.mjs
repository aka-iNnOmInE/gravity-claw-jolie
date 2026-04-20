import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const logDbPath = path.join(process.cwd(), 'save', 'group_logs.sqlite');
const memDbPath = path.join(process.cwd(), 'save', 'memory.sqlite');

const logDb = new Database(logDbPath);
const memDb = new Database(memDbPath);

const eucAtId = '-1001323459693';

const report = {
    channel: 'EUC AT',
    id: eucAtId,
    facts: 0,
    topics: [],
    backfill: {},
    latestLog: null
};

// 1. Facts
try {
    const res = memDb.prepare('SELECT COUNT(*) as count FROM user_facts WHERE source_chat_id = ?').get(eucAtId);
    report.facts = res.count;
} catch (e) {}

// 2. Topics & Migration State
try {
    const topics = logDb.prepare('SELECT topic_id, last_processed_timestamp FROM migration_state WHERE chat_id = ?').all(eucAtId);
    for (const t of topics) {
        let topicName = 'General / Small Talk';
        if (t.topic_id !== 'general' && t.topic_id !== 'null') {
            const nameRes = logDb.prepare('SELECT topic_title FROM topic_names WHERE chat_id = ? AND topic_id = ?').get(eucAtId, t.topic_id);
            if (nameRes) topicName = nameRes.topic_title;
            else topicName = `Topic ${t.topic_id}`;
        }
        report.topics.push({ id: t.topic_id, name: topicName, progress: t.last_processed_timestamp });
    }
} catch (e) {}

// 3. Backfill
try {
    report.backfill = logDb.prepare('SELECT * FROM backfill_jobs WHERE chat_id = ?').get(eucAtId);
} catch (e) {}

// 4. Latest Log
try {
    report.latestLog = logDb.prepare('SELECT timestamp FROM group_logs WHERE chat_id = ? ORDER BY timestamp DESC LIMIT 1').get(eucAtId);
} catch (e) {}

console.log(JSON.stringify(report, null, 2));

logDb.close();
memDb.close();
