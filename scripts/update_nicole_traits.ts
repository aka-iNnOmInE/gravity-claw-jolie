import sqlite3 from 'better-sqlite3';

const db = sqlite3('save/memory.sqlite');

const username = "Nicole";
const data = {
    alias: "Nicole 'Nici' Widlroither",
    characterVibe: "Sehr lieb, nett, freundlich, kameradschaftlich und gesellig.",
    notes: "Fährt ein Inmotion V14. Ein Herzensmensch in der Community.",
    roles: JSON.stringify(["EUC Fahrerin"]),
    last_seen: new Date().toISOString()
};

db.prepare(`
    UPDATE user_profiles 
    SET alias = ?, character_vibe = ?, notes = ?, roles = ?, last_seen = ?
    WHERE user_name = ?
`).run(data.alias, data.characterVibe, data.notes, data.roles, data.last_seen, username);

console.log(`✅ Nicole's profile updated to: ${data.characterVibe}`);

db.close();
