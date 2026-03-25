import sqlite3 from 'better-sqlite3';

const db = new sqlite3('save/memory.sqlite');
console.log('🧹 Purging poisoned memories via Internal Script...');

const queries = [
    "DELETE FROM memories WHERE content LIKE '%42 Modelle%'",
    "DELETE FROM memories WHERE content LIKE '%3 Monate%'",
    "DELETE FROM memories WHERE content LIKE '%functional anonymity%'",
    "DELETE FROM memories WHERE content LIKE '%funktionalen Anonymität%'"
];

for (const q of queries) {
    const res = db.prepare(q).run();
    console.log(`✅ Query: ${q} -> Deleted ${res.changes} rows.`);
}

db.pragma('vacuum');
db.close();
console.log('✨ Memory Purge Success.');
