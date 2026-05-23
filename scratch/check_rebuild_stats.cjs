const Database = require('better-sqlite3');
const path = require('path');

const memDbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'memory.sqlite');
const db = new Database(memDbPath, { readonly: true });

const chatId = '-1001323459693';

const factCount = db.prepare('SELECT COUNT(*) as count FROM user_facts WHERE source_chat_id = ?').get(chatId).count;
const latestFact = db.prepare('SELECT created_at FROM user_facts WHERE source_chat_id = ? ORDER BY created_at DESC LIMIT 1').get(chatId);

console.log(`\n--- Status-Check: EUC AT Rebuild ---`);
console.log(`Migrierte Fakten: ${factCount}`);
if (latestFact) {
    console.log(`Zeitstempel des neuesten Fakts: ${latestFact.created_at}`);
}

db.close();
