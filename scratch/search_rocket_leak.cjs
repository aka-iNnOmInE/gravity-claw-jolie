const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

console.log(`\n--- Suche nach 'Rocket' und 'leak' / 'undicht' ---`);

const query = `
    SELECT user_name, text, timestamp, chat_title 
    FROM group_logs 
    WHERE text LIKE '%Rocket%' 
    AND (text LIKE '%leak%' OR text LIKE '%undicht%' OR text LIKE '%Wasser%' OR text LIKE '%feucht%')
    ORDER BY timestamp DESC
`;

const results = db.prepare(query).all();
console.table(results);

db.close();
