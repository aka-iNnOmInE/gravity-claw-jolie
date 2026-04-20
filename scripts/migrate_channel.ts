import { MigrationService } from "../src/migration_service.js";

async function main() {
    console.log("🚀 [MIGRATE] Starting persona-based EUC Fact Migration (CLI Wrapper)...");
    
    const cliArg = process.argv[2];
    const targetIds = cliArg ? [cliArg] : ["-1001323459693", "-1001288863670", "-1002420417981", "-1002127264871", "-1001902304481"];
    let grandTotal = 0;

    for (const id of targetIds) {
        console.log(`\n📌 [CHANNEL] Processing ${id}...`);
        const result = await MigrationService.getInstance().runBatch(id);
        grandTotal += result.added;
        console.log(`   ✅ Channel result: ${result.added} facts added.`);
    }

    console.log(`\n🏁 [MIGRATE] Total facts added across all channels: ${grandTotal}`);
}

main().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});

