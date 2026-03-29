import { modelsManager } from "./src/models_manager.js";
import { modelScout } from "./src/model_scout.js";

async function runEliteScout() {
    console.log("🏆 [ELITE SCOUT] Manual Reference-Benchmark for High-End Models...");
    console.log("💰 [NOTICE] This will incur costs for the selected premium models.");

    const eliteModels = [
        "anthropic/claude-3.5-sonnet",
        "openai/gpt-4o",
        "google/gemini-pro-1.5",
        "meta-llama/llama-3.1-405b"
    ];

    console.log(`🎯 [PLAN] Benchmarking ${eliteModels.length} top-tier models for reference scores.\n`);

    let successes = 0;
    for (const modelId of eliteModels) {
        process.stdout.write(`  ⏳ Testing ${modelId}... `);
        try {
            const ok = await modelScout.scoutModel(modelId);
            if (ok) {
                successes++;
                console.log("✅ OK (Scoring Updated)");
            } else {
                console.log("❌ FAILED (Check balance/status)");
            }
        } catch (e) {
            console.log("❌ ERROR");
        }
        // Throttle for stability
        await new Promise(r => setTimeout(r, 2000));
    }

    console.log(`\n✨ [COMPLETE] Scouted ${eliteModels.length} elite models. ${successes} updated.`);
    console.log("📈 [DASHBOARD] Refresh your dashboard to see the updated reference scores.");
}

runEliteScout().catch(console.error);
