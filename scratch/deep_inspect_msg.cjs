const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('C:', 'Users', 'heinz', 'Desktop', 'Gravity Claw', 'save', 'group_logs.sqlite');
const db = new Database(dbPath, { readonly: true });

const ts = '2026-05-14T06:02:52.000Z';

console.log(`\n--- Deep Inspection of message at ${ts} ---`);
const msg = db.prepare('SELECT * FROM group_logs WHERE timestamp = ?').get(ts);

if (msg) {
    console.log(`User: ${msg.user_name}`);
    console.log(`Text in DB: "${msg.text}"`);
    console.log(`Topic ID: ${msg.topic_id}`);
} else {
    console.log("Nachricht nicht gefunden!");
}

db.close();
