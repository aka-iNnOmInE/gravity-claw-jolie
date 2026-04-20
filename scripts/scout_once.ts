import { modelScout } from "../src/model_scout.js";

const modelId = "z-ai/glm-4.5-air:free";

async function main() {
    console.log(`🚀 [MANUAL-SCOUT] Starting custom test run for: ${modelId}`);
    
    // Perform 3 consecutive runs to get a better stability average
    for (let i = 1; i <= 3; i++) {
        console.log(`\n🔄 Run ${i}/3...`);
        const success = await modelScout.scoutModel(modelId);
        console.log(`🏁 Run ${i} finished. Success: ${success}`);
    }
    
    console.log("\n✅ [MANUAL-SCOUT] All test runs complete.");
    process.exit(0);
}

main().catch(err => {
    console.error("❌ Fatal error during manual scout:", err);
    process.exit(1);
});
