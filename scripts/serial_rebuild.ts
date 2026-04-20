import { client } from '../src/bot.js';
import { ChroniclerService } from '../src/chronicler_service.js';
import { MigrationService } from '../src/migration_service.js';

const TARGET_ID = "-1001323459693"; // EUC AT (The Primary Target)
const TARGET_NAME = "EUC AT";

async function serialSync() {
    console.log(`🚀 [SERIAL-SYNC] Starting exclusive recovery for: ${TARGET_NAME}...`);
    await client.connect();
    
    // We will process in batches of 3000 messages (3 chronicler runs)
    const MAX_CYCLES = 50; // Deep archive coverage (up to 50k messages)
    let totalMsgs = 0;
    
    for (let i = 0; i < MAX_CYCLES; i++) {
        console.log(`\n📦 [Cycle ${i+1}/${MAX_CYCLES}] Recovery in progress...`);
        
        // 🔄 Step 1: Backfill 1000 messages
        const fetched = await ChroniclerService.getInstance().runHistoricalBatch(client, TARGET_ID);
        totalMsgs += fetched;
        
        if (fetched === 0) {
            console.log('🏁 [SERIAL-SYNC] No more messages found or target date reached.');
            break;
        }

        // 🧠 Step 2: Immediate extraction for THIS batch
        console.log(`   🧠 Extracting facts for this batch...`);
        const result = await MigrationService.getInstance().runBatch(TARGET_ID);
        console.log(`   ✅ Extracted ${result.added} verified facts.`);
    }
    
    console.log(`\n🏆 [SERIAL-SYNC] Exclusive phase for ${TARGET_NAME} finished. Total messages restored: ${totalMsgs}`);
    process.exit(0);
}

serialSync().catch(err => {
    console.error('❌ [SERIAL-SYNC] Critical error:', err);
    process.exit(1);
});
