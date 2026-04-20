import { MigrationService } from "../src/migration_service.js";

const TARGET_CHAT_ID = process.argv[2] || "-1001323459693"; // Default: EUC AT
const MAX_ITERATIONS = 50; // Total batches to process in this run

async function main() {
    console.log(`\n🚀 [TURBO-MIGRATE] Starting automated 2024 recovery for: ${TARGET_CHAT_ID}`);
    console.log(`🎯 Plan: Running up to ${MAX_ITERATIONS} batches.`);

    const service = MigrationService.getInstance();
    let totalFactsAdded = 0;
    let iteration = 0;

    for (iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
        console.log(`\n🔄 [BATCH ${iteration}/${MAX_ITERATIONS}] Processing...`);
        
        try {
            const result = await service.runBatch(TARGET_CHAT_ID);
            
            if (result.added === 0 && result.topicsProcessed === 0) {
                console.log(`🏁 [DONE] No more messages found for migration. Stopping at batch ${iteration}.`);
                break;
            }

            totalFactsAdded += result.added;
            console.log(`✨ Batch complete: ${result.added} facts added (${result.topicsProcessed} topics processed).`);
            console.log(`📈 Grand total this run: ${totalFactsAdded}`);

            // Safety delay to prevent API flooding and allow logging sync
            await new Promise(r => setTimeout(r, 2000));

        } catch (err: any) {
            console.error(`❌ [FATAL] Iteration ${iteration} failed:`, err.message);
            break;
        }
    }

    console.log(`\n✅ [FINAL] Turbo Migration session finished.`);
    console.log(`📥 Total Facts Added: ${totalFactsAdded}`);
    console.log(`📉 Last Batch Processed: ${iteration - 1}`);
    process.exit(0);
}

main().catch(err => {
    console.error("🔥 Fatal error:", err);
    process.exit(1);
});
