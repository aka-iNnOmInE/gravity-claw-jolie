import { modelScout } from "./src/model_scout.js";

async function runLowEndScout() {
    console.log("🚀 Starting Low-End Budget scouting (Target: < 0.05 $)...");
    
    // Candidates in the extreme low-cost segment
    const candidates = [
        "deepseek/deepseek-chat",
        "qwen/qwen-2.5-72b-instruct",
        "meta-llama/llama-3.1-8b-instruct", // Paid tier for better stability
        "google/gemini-2.0-flash-lite-001" // Might be close to 0.05 on some providers
    ];

    for (const modelId of candidates) {
        try {
            console.log(`\n--- [LOW-END TEST] ${modelId} ---`);
            await modelScout.scoutModel(modelId);
            await new Promise(r => setTimeout(r, 2000));
        } catch (e) {
            console.error(`❌ Failed to scout ${modelId}:`, e);
        }
    }

    console.log("\n✅ Low-End scouting finished.");
}

runLowEndScout().catch(console.error);
