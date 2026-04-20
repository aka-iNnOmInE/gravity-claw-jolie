import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));
const row = db.prepare(`SELECT * FROM group_logs WHERE chat_id = '-1001323459693' ORDER BY timestamp ASC LIMIT 1`).get() as any;

if (row) {
    console.log(`\n📅 Oldest message in EUC AT:`);
    console.log(`   - ID: ${row.msg_id}`);
    console.log(`   - Date: ${row.timestamp}`);
    console.log(`   - Text: ${row.text.substring(0, 50)}...`);
} else {
    console.log("\n❌ No messages found for EUC AT.");
}
db.close();
