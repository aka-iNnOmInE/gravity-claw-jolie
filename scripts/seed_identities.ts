import sqlite3 from 'better-sqlite3';

const db = sqlite3('save/memory.sqlite');

const initialProfiles = [
    { name: 'Marc', relationship: 'Bruder', notes: 'Geburtstag 20.03.' },
    { name: 'Jürgen', relationship: 'Bruder', notes: 'Geburtstag 14.02.' },
    { name: 'Dominik', relationship: 'Sohn', notes: 'Geburtstag 16.05.' },
    { name: 'Nicole', relationship: 'Tochter', notes: 'Geburtstag 23.11.' },
    { name: 'Mario', relationship: 'Enger Freund', notes: 'Zusammenessen mit Tom und Heinz' },
    { name: 'Tom', relationship: 'Enger Freund', alias: 'Tom Himetzberger', notes: 'Zusammenessen mit Mario und Heinz' },
    { name: 'Alexandra', relationship: 'Beste Freundin', alias: 'Ali', notes: 'Geburtstag 18.08.1973' }
];

db.transaction(() => {
    const upsert = db.prepare(`
        INSERT INTO user_profiles (user_name, relationship, alias, notes, last_seen)
        VALUES (?, ?, ?, ?, datetime('now'))
        ON CONFLICT(user_name) DO UPDATE SET
            relationship = excluded.relationship,
            alias = excluded.alias,
            notes = excluded.notes
    `);

    for (const p of initialProfiles) {
        upsert.run(p.name, p.relationship, p.alias || null, p.notes);
    }
})();

console.log(`✅ Pre-seeded ${initialProfiles.length} profiles.`);
db.close();
