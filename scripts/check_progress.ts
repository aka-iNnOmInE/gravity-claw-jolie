import Database from "better-sqlite3";
import path from "path";

async function check() {
    const db = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    
    const totalMsgs = db.prepare("SELECT COUNT(*) as c FROM group_logs WHERE chat_id = '-1002420417981'").get().c;
    const factCount = memDb.prepare("SELECT COUNT(*) as c FROM user_facts").get().c;
    const bridgeStaged = db.prepare("SELECT COUNT(*) as c FROM migration_state WHERE chat_id = '-1002420417981'").get().c;
    
    console.log(JSON.stringify({ 
        totalMsgs, 
        factCount, 
        bridgeStagingState: bridgeStaged,
        timestamp: new Date().toISOString()
    }, null, 2));
    
    db.close();
    memDb.close();
}
check();
