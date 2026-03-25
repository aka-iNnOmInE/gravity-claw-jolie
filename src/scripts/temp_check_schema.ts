import sqlite3 from 'better-sqlite3';

const db = new sqlite3('save/memory.sqlite');
const tableInfo = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', JSON.stringify(tableInfo, null, 2));

if (tableInfo.length > 0) {
    const columns = db.prepare(`PRAGMA table_info(${tableInfo[0].name})`).all();
    console.log(`Columns in ${tableInfo[0].name}:`, JSON.stringify(columns, null, 2));
}

db.close();
