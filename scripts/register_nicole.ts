import sqlite3 from 'better-sqlite3';

const db = sqlite3('save/memory.sqlite');

const username = "Nicole";
const data = {
    alias: "Nicole Widlroither",
    location: "Bregenz",
    notes: "Fährt ein Inmotion V14. Gruppen: P6 Group Order, BEGODE OFFICIAL SERVICE, Local EUC group rides, E-Sk8 Vienna, Austrian PEV Crew, EUC AT.",
    roles: JSON.stringify(["EUC Rider"]),
    last_seen: new Date().toISOString()
};

// Check if she exists
const existing = db.prepare("SELECT * FROM user_profiles WHERE user_name = ?").get(username);

if (existing) {
    db.prepare(`
        UPDATE user_profiles 
        SET alias = ?, location = ?, notes = ?, roles = ?, last_seen = ?
        WHERE user_name = ?
    `).run(data.alias, data.location, data.notes, data.roles, data.last_seen, username);
    console.log(`✅ Updated existing profile for ${username}`);
} else {
    db.prepare(`
        INSERT INTO user_profiles (user_name, alias, location, notes, roles, last_seen)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(username, data.alias, data.location, data.notes, data.roles, data.last_seen);
    console.log(`✅ Created new profile for ${username}`);
}

db.close();
