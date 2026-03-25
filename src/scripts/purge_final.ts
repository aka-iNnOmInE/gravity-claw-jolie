import sqlite3 from 'better-sqlite3';

const db = new sqlite3('save/memory.sqlite');
console.log('🧹 Final Memory Purge (Corrected Column)...');

const terms = ['42 Modelle', '3 Monate', 'functional anonymity', 'funktionalen Anonymität'];

for (const term of terms) {
    try {
        const stmt = db.prepare('DELETE FROM memories WHERE text LIKE ?');
        const res = stmt.run(`%${term}%`);
        console.log(`✅ Term [${term}]: Deleted ${res.changes} rows.`);
    } catch (err) {
        console.error(`❌ Error with term [${term}]:`, err.message);
    }
}

db.pragma('vacuum');
db.close();
console.log('✨ Cleanup Complete.');
