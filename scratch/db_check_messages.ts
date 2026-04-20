import Database from "better-sqlite3";
import path from "path";

const logsDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));

try {
    const chatStats = logsDb.prepare("SELECT chat_id, chat_title, COUNT(*) as count FROM group_logs GROUP BY chat_id").all();
    console.log("Group Logs Stats:", chatStats);

    const eucAtMessages = logsDb.prepare("SELECT COUNT(*) as count FROM group_logs WHERE chat_id = '-1001323459693'").get();
    console.log("EUC AT Messages Count:", eucAtMessages);

} catch (err) {
    console.error("Error checking databases:", err);
} finally {
    logsDb.close();
}
