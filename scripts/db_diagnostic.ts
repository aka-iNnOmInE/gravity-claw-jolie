import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const SAVE_DIR = 'save';
const UIDS = ['6313804379', '7664605115', '982810274', '8769886256'];

async function runDiagnostics() {
    console.log('🛡️ [DIAGNOSTIC] Starting Deep Data Audit...\n');

    const files = fs.readdirSync(SAVE_DIR);
    const dbFiles = files.filter(f => f.endsWith('.sqlite') || f.endsWith('.db'));

    for (const dbFile of dbFiles) {
        const dbPath = path.join(SAVE_DIR, dbFile);
        console.log(`\n--- Inspecting: ${dbPath} ---`);
        try {
            const db = new Database(dbPath);
            const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();

            for (const table of tables as any) {
                const info = db.prepare(`PRAGMA table_info(${table.name})`).all();
                const columns = (info as any).map((c: any) => c.name);
                
                // Look for chat_id or user_id columns
                const idCol = columns.find((c: string) => c === 'chat_id' || c === 'user_id' || c === 'sender_id');

                if (idCol) {
                    for (const uid of UIDS) {
                        try {
                            const result = db.prepare(`SELECT COUNT(*) as count FROM ${table.name} WHERE ${idCol} = ?`).get(uid);
                            if ((result as any).count > 0) {
                                console.log(`   ✅ TABLE [${table.name}]: Found ${(result as any).count} entries for UID ${uid}`);
                            }
                        } catch (e) {}
                    }
                } else {
                    const total = db.prepare(`SELECT COUNT(*) as count FROM ${table.name}`).get();
                    console.log(`   ℹ️ TABLE [${table.name}]: ${ (total as any).count } total rows (No ID column found)`);
                }
            }
            db.close();
        } catch (err: any) {
            console.log(`   ❌ Error reading ${dbFile}: ${err.message}`);
        }
    }

    console.log('\n🛡️ [DIAGNOSTIC] Audit Complete.');
}

runDiagnostics();
