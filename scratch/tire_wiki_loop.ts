import { MigrationService } from "../src/migration_service.js";

const TARGET_ID = "-1001902304481";

async function totalRefresh() {
    console.log(`\n🚀 [TIRE-WIKI REFRESH] Starting full technical migration for ${TARGET_ID}...`);
    
    let totalAdded = 0;
    let round = 1;

    while (true) {
        console.log(`\n⏳ [TIRE-ROUND ${round}] Processing technical batches...`);
        const result = await MigrationService.getInstance().runBatch(TARGET_ID);
        
        if (result.added === 0 && result.topicsProcessed === 0) {
            console.log("\n✅ [FINISH] Technical knowledge ingestion complete.");
            break;
        }

        totalAdded += result.added;
        console.log(`   🛠️ Extracted ${result.added} technical facts this round (Total Wiki: ${totalAdded})`);
        round++;
        
        // Small cooldown
        await new Promise(r => setTimeout(r, 100));
    }

    console.log(`\n🏁 [COMPLETE] High-Fidelity Tire Knowledge build complete: ${totalAdded} facts stored.`);
}

totalRefresh().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
