import Database from "better-sqlite3";
import path from "path";
import { MigrationService } from "../src/migration_service.js";

const TARGET_ID = "-1002420417981";

async function totalRefresh() {
    console.log(`\n🔄 [TOTAL-REFRESH] Starting complete reset for ${TARGET_ID}...`);

    // 1. Wipe Facts
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    const factWipe = memDb.prepare(`DELETE FROM user_facts WHERE source_chat_id = ?`).run(TARGET_ID);
    console.log(`   🗑️ Deleted ${factWipe.changes} old facts.`);
    memDb.close();

    // 2. Wipe Migration State
    const logDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"));
    const stateWipe = logDb.prepare(`DELETE FROM migration_state WHERE chat_id = ?`).run(TARGET_ID);
    console.log(`   🔄 Reset migration state (checkpoints).`);
    logDb.close();

    console.log("\n🚀 Starting Looping Migration (Turbo Mode)...");
    
    let totalAdded = 0;
    let round = 1;

    while (true) {
        console.log(`\n⏳ [ROUND ${round}] Processing batch...`);
        const result = await MigrationService.getInstance().runBatch(TARGET_ID);
        
        if (result.added === 0 && result.topicsProcessed === 0) {
            console.log("\n✅ [FINISH] No more messages to process.");
            break;
        }

        totalAdded += result.added;
        console.log(`   ✨ Added ${result.added} facts this round (Total: ${totalAdded})`);
        round++;

        // Small cooldown to prevent rate limiting or thermal throttling (informational)
        await new Promise(r => setTimeout(r, 100));
    }

    console.log(`\n🏁 [COMPLETE] Total facts extracted with v13.7 Intelligence: ${totalAdded}`);
}

totalRefresh().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
