import sqlite3 from 'better-sqlite3';

const db = new sqlite3('save/memory.sqlite');
const table = 'memories';
try {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();
    console.log(`--- Schema for ${table} ---`);
    for (const col of columns) {
        console.log(`Column: ${col.name} (Type: ${col.type})`);
    }
} catch (e) {
    console.error('Error reading schema:', e);
}
db.close();
