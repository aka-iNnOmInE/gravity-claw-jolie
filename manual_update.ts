import { modelsManager } from "./src/models_manager.js";
import { modelScout } from "./src/model_scout.js";
import { globalUserSettings, loadSettings } from "./src/settings.js";

async function runManualUpdate() {
    console.log("🚀 [MANUAL UPDATE] Starting discovery and scouting pass...");
    
    // 1. Load latest settings
    loadSettings();
    const settings = Object.values(globalUserSettings)[0] || { maxInputPrice: 1.50 };
    const limit = settings.maxInputPrice || 1.50;
    console.log(`📊 [CONFIG] Current Price Limit: $${limit.toFixed(2)}/M Tok`);

    // 2. Discover new models (e.g., Alibaba Wan 2.6)
    console.log("📡 [DISCOVERY] Checking OpenRouter for new models...");
    await modelsManager.discoverNewModels();

    // 3. Filter candidates within budget
    const allModels = modelsManager.getAllModels();
    const candidates = allModels.filter(m => 
        m.inputPrice === 0 || (m.inputPrice !== undefined && m.inputPrice <= limit)
    );

    console.log(`🎯 [PLAN] Found ${candidates.length} candidates within budget.`);
    
    // 4. Scout each candidate (taking the ones with lowest successes first)
    // Limited to top 15 to ensure a quick response
    const toScout = candidates
        .sort((a, b) => (a.successCount || 0) - (b.successCount || 0))
        .slice(0, 15);

    console.log(`🚀 [SCOUTING] Benchmarking ${toScout.length} unique candidates...`);

    let successes = 0;
    for (const model of toScout) {
        process.stdout.write(`  ⏳ Testing ${model.id}... `);
        try {
            const ok = await modelScout.scoutModel(model.id);
            if (ok) {
                successes++;
                console.log("✅ OK");
            } else {
                console.log("❌ FAILED");
            }
        } catch (e) {
            console.log("❌ ERROR");
        }
        // Small throttle
        await new Promise(r => setTimeout(r, 1000));
    }

    console.log(`\n✨ [COMPLETE] Scouted ${toScout.length} models. ${successes} successful.`);
    console.log(`📈 [PROMOTION] Stable models are now automatically promoted.`);
}

runManualUpdate().catch(console.error);
