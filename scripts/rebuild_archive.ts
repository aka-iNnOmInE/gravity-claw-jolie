import { client } from '../src/bot.js';
import { ChroniclerService } from '../src/chronicler_service.js';
import { MigrationService } from '../src/migration_service.js';

const TARGETS = [
    { id: "-1001323459693", name: "EUC AT" },
    { id: "-1001902304481", name: "EUC Tires chat" },
    { id: "-1002420417981", name: "Local EUC group rides" },
    { id: "-1002127264871", name: "RogerEUC PEV Tech Talk" }
];

async function rebuild() {
    console.log('🚀 [REBUILD] Starting professional archive reconstruction...');
    await client.connect();

    for (const target of TARGETS) {
        console.log(`\n📦 Processing ${target.name}...`);

        // 🔄 Step 1: Backfill 2000 msgs per channel (2 batches of 1000)
        for (let i = 0; i < 2; i++) {
            console.log(`   📜 Fetching batch ${i + 1}/2...`);
            await ChroniclerService.getInstance().runHistoricalBatch(client, target.id);
        }

        // 💡 Step 2: Extract facts with high-fidelity v15.2 standard
        console.log(`   🧠 Extracting high-fidelity facts...`);
        const result = await MigrationService.getInstance().runBatch(target.id);
        console.log(`   ✅ Extracted ${result.added} professional facts.`);
    }

    console.log('\n🏆 [REBUILD] First high-fidelity layer complete.');
    process.exit(0);
}

rebuild().catch(err => {
    console.error('❌ [REBUILD] Fatal error:', err);
    process.exit(1);
});
