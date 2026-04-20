import Database from "better-sqlite3";
import path from "path";

const logDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
const result = logDb.prepare('SELECT min(timestamp) as start, max(timestamp) as end FROM group_logs').get();
if (result && result.start) {
    console.log(`Log Range: ${new Date(result.start * 1000).toISOString()} TO ${new Date(result.end * 1000).toISOString()}`);
} else {
    console.log("No logs found in group_logs table.");
}


logDb.close();
