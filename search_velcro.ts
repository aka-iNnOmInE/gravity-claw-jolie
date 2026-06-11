import Database from 'better-sqlite3';

function searchDb() {
    try {
        const db = new Database('save/group_logs.sqlite', { readonly: true });
        const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table'`).all() as any[];
        const tableName = tables.find(t => t.name !== 'sqlite_sequence')?.name || tables[0].name;

        console.log(`Searching table: ${tableName}`);
        const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as any[];
        const textCols = columns.filter(c => c.type.toUpperCase().includes('TEXT') || c.type.toUpperCase().includes('VARCHAR') || c.type === '').map(c => c.name);
        
        let condition = textCols.map(c => `${c} LIKE '%amazon%' OR ${c} LIKE '%BRAVESHINE%' OR ${c} LIKE '%http%'`).join(' OR ');

        const results = db.prepare(`SELECT * FROM ${tableName} WHERE ${condition}`).all() as any[];
        
        results.forEach(r => {
            const str = JSON.stringify(r).toLowerCase();
            if (str.includes('daniel')) {
                console.log(str);
            }
        });
        
        db.close();
    } catch (e: any) {
        console.log(`error: ${e.message}`);
    }
}

searchDb();
