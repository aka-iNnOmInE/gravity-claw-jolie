const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

console.log(`\n--- Globale Suche nach dem Text 'läuft Öl' ---`);

const query = `
    SELECT user_name, text, timestamp, topic_id 
    FROM group_logs 
    WHERE text LIKE '%läuft Öl%' OR text LIKE '%Federung%'
    ORDER BY timestamp DESC
    LIMIT 20
`;

const results = db.prepare(query).all();
console.table(results);

db.close();
