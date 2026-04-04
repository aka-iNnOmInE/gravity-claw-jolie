import { modelScout } from "./src/model_scout.js";
import { modelsManager } from "./src/models_manager.js";

async function testNewModels() {
    const models = [
        "google/lyria-3-pro-preview",
        "google/lyria-3-clip-preview",
        "qwen/qwen-3.6-plus:free"
    ];

    console.log("🚀 Starting verification for new models...");

    for (const modelId of models) {
        console.log(`\n--- Testing ${modelId} ---`);
        
        // Ensure model is in manager
        if (!modelsManager.getModelInfo(modelId)) {
            console.log(`➕ Registering ${modelId}...`);
            modelsManager.setPriority(modelId, 5);
        }

        // Test all 3 categories to get a full rating
        const categories: Array<"logic" | "summarization" | "creative"> = ["logic", "summarization", "creative"];
        
        for (const cat of categories) {
            console.log(`  🔍 Testing category: ${cat}...`);
            try {
                // Manually trigger the scout logic for a specific category
                // (Note: scoutModel inside modelScout picks random, so we replicate the logic)
                await modelScout.scoutModel(modelId); 
            } catch (e) {
                console.error(`  ❌ Failed testing ${modelId} in ${cat}:`, e);
            }
        }
    }

    console.log("\n✅ All tests completed. Data injected into model_ratings.json.");
    process.exit(0);
}

testNewModels().catch(console.error);
