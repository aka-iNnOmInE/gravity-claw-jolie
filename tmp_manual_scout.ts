import { modelScout } from "./src/model_scout.js";
import { modelsManager } from "./src/models_manager.js";

async function runManualScout() {
    console.log("🚀 Starting manual budget-model scouting...");
    
    // Interesting low-budget models to test
    const candidates = [
        "openai/gpt-4o-mini",
        "meta-llama/llama-3.1-70b-instruct",
        "anthropic/claude-3-haiku",
        "google/gemini-2.0-flash-lite-001",
        "mistralai/mistral-small-24b-instruct-2501"
    ];

    for (const modelId of candidates) {
        try {
            console.log(`\n--- [TEST] ${modelId} ---`);
            // Run all 3 categories for these specific models to get a full picture
            await modelScout.scoutModel(modelId); // random cat
            // wait a bit to avoid rate limits
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`❌ Failed to scout ${modelId}:`, e);
        }
    }

    console.log("\n✅ Manual scouting finished. Updating scores...");
}

runManualScout().catch(console.error);
