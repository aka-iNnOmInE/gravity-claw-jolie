import Database from "better-sqlite3";
import * as path from "path";

const DB_PATH = path.join(process.cwd(), "save", "memory.sqlite");
const db = new Database(DB_PATH);

console.log("Suche nach dem fehlerhaften Fakt...");
const rows = db.prepare(`SELECT id, text FROM memories WHERE text LIKE '%Andi empfiehlt für Personen mit 100kg%'`).all() as {id: number, text: string}[];

if (rows.length === 0) {
    console.log("Fakt nicht gefunden.");
} else {
    for (const row of rows) {
        console.log(`Gefunden (ID ${row.id}): ${row.text}`);
        
        // Option 1: Löschen
        db.prepare(`DELETE FROM memories WHERE id = ?`).run(row.id);
        console.log(`Fakt ID ${row.id} wurde aus dem Vektor-Speicher gelöscht.`);
        
        // Alternativ könnten wir ihn auch umschreiben und das Embedding neu generieren, 
        // aber Löschen ist bei kontextlosen Vergleichen meist sicherer.
    }
}
