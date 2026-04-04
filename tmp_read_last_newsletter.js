import Database from "better-sqlite3";
const db = new Database("save/interaction_log.sqlite");
const row = db.prepare("SELECT text FROM interactions ORDER BY id DESC LIMIT 1").get();
console.log(row ? row.text : "No interaction found.");
db.close();
