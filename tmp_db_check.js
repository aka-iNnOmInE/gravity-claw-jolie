import sqlite3 from 'better-sqlite3';
import fs from 'fs';

const dbLogs = sqlite3('save/group_logs.sqlite');
const dbMem = sqlite3('save/memory.sqlite');

try {
    console.log("--- Tables in group_logs ---");
    const tables = dbLogs.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    console.log(JSON.stringify(tables, null, 2));

    const tableName = tables.find(t => t.name.includes('message'))?.name || 'group_messages';
    console.log(`\n--- Names in ${tableName} ---`);
    const logNames = dbLogs.prepare(`SELECT DISTINCT user_name FROM ${tableName} LIMIT 10`).all();
    console.log(JSON.stringify(logNames, null, 2));
} catch (e) {
    console.error("Error logs:", e.message);
}

try {
    console.log("\n--- Identity Profiles ---");
    const memProfiles = dbMem.prepare("SELECT user_name, alias, roles FROM user_profiles LIMIT 10").all();
    console.log(JSON.stringify(memProfiles, null, 2));
} catch (e) {
    console.error("Error mem:", e.message);
}
