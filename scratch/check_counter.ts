import Database from "better-sqlite3";
import path from "path";

const memoryDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));

try {
    const activeFacts = memoryDb.prepare("SELECT COUNT(*) as count FROM user_facts WHERE status = 'ACTIVE'").get();
    console.log("Current ACTIVE facts:", activeFacts.count);
} catch (err) {
    console.error("Error:", err);
} finally {
    memoryDb.close();
}
