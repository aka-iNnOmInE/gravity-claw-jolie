const Database = require('better-sqlite3');
const path = require('path');

const memDbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'memory.sqlite');
const db = new Database(memDbPath, { readonly: true });

console.log(`\n--- Suche nach Johannes, Daniel und Rocket ---`);

const query = `
    SELECT user_name, fact, created_at, source_chat_id 
    FROM user_facts 
    WHERE (fact LIKE '%Johannes%' OR fact LIKE '%Daniel%')
    AND fact LIKE '%Rocket%'
    ORDER BY created_at DESC
`;

const results = db.prepare(query).all();

if (results.length === 0) {
    console.log("Keine direkten Treffer gefunden. Versuche breitere Suche...");
    const broadQuery = `
        SELECT user_name, fact, created_at 
        FROM user_facts 
        WHERE fact LIKE '%Rocket%' 
        AND (fact LIKE '%gekauft%' OR fact LIKE '%kauf%')
        ORDER BY created_at DESC
    `;
    const broadResults = db.prepare(broadQuery).all();
    console.table(broadResults);
} else {
    console.table(results);
}

db.close();
