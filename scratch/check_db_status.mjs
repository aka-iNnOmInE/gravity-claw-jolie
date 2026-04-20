import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'save', 'group_logs.sqlite');
const db = new Database(dbPath);

console.log('--- SCHEMA Check ---');
try {
    const tableInfo = db.prepare("PRAGMA table_info(migration_state)").all();
    console.table(tableInfo);
} catch (e) {
    console.error("No migration_state table or error:", e.message);
}

console.log('\n--- MIGRATION STATE ---');
try {
    const states = db.prepare('SELECT * FROM migration_state').all();
    console.table(states);
} catch (e) {
    console.error("Migration state query failed:", e.message);
}

console.log('\n--- BACKFILL JOBS ---');
try {
    const jobs = db.prepare('SELECT * FROM backfill_jobs').all();
    console.table(jobs);
} catch (e) {
    console.error("Backfill jobs query failed:", e.message);
}

db.close();
