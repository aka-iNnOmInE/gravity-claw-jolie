import Database from 'better-sqlite3';
import * as path from 'path';

const saveDir = path.join(process.cwd(), 'save');
const dbs = ['group_logs.sqlite', 'chat.sqlite', 'interaction_log.sqlite', 'logs.sqlite', 'memory.sqlite', 'chat_logger.sqlite'];

dbs.forEach(dbFile => {
    try {
        const dbPath = path.join(saveDir, dbFile);
        const db = new Database(dbPath, { readonly: true });
        
        const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as any[];
        
        for (const table of tables) {
            const tableName = table.name;
            try {
                const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as any[];
                const textColumns = columns.filter(c => c.type.toUpperCase() === 'TEXT' || c.type.toUpperCase() === 'VARCHAR').map(c => c.name);
                
                if (textColumns.length > 0) {
                    const conditions = textColumns.map(col => `${col} LIKE '%Daily Digest:%' OR ${col} LIKE '%Keine Aktivität%'`).join(' OR ');
                    const query = `SELECT * FROM ${tableName} WHERE ${conditions}`;
                    const rows = db.prepare(query).all() as any[];
                    if (rows.length > 0) {
                        console.log(`\n--- Found ${rows.length} match(es) in ${dbFile} (Table: ${tableName}) ---`);
                        rows.forEach((r, i) => console.log(`[Match ${i+1}]:`, JSON.stringify(r).substring(0, 500)));
                    }
                }
            } catch(e) {}
        }
        db.close();
    } catch(e) {}
});
