const Database = require('better-sqlite3');
const path = require('path');

const memDbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'memory.sqlite');
const db = new Database(memDbPath, { readonly: true });

const channels = [
    { id: '-1001323459693', name: 'EUC AT' },
    { id: '-1001902304481', name: 'EUC Tires' },
    { id: '-1002420417981', name: 'Local EUC' },
    { id: '-1001780819425', name: 'RogerEUC' }
];

console.log(`\n--- Neue Fakten seit dem 12.05.2026 (System-Stillstand) ---`);

let grandTotal = 0;
const results = channels.map(ch => {
    const row = db.prepare(`
        SELECT COUNT(*) as count 
        FROM user_facts 
        WHERE source_chat_id = ? 
        AND created_at >= '2026-05-12'
    `).get(ch.id);
    
    grandTotal += row.count;
    return { Kanal: ch.name, 'Neue Fakten': row.count };
});

console.table(results);
console.log(`Gesamtanzahl neuer Fakten: ${grandTotal}`);

db.close();
