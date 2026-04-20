import Database from "better-sqlite3";
import path from "path";

const logDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
const sId = '-1001323459693';
const count = logDb.prepare(`SELECT COUNT(*) as c FROM group_logs WHERE chat_id = ? AND (topic_id IS NULL OR topic_id = 'general')`).get(sId);
const range = logDb.prepare(`SELECT min(timestamp) as start, max(timestamp) as end FROM group_logs WHERE chat_id = ? AND (topic_id IS NULL OR topic_id = 'general')`).get(sId);

console.log(`General messages for ${sId}: ${count.c}`);
console.log(`Range: ${range.start} TO ${range.end}`);
logDb.close();
