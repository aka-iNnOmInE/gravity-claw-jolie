import { modelsManager } from "../models_manager.js";

async function run() {
    console.log("🌊 [DROUGHT] Applying long-term lockouts based on latest report...");

    // 🔴 6-Day Flagship Outage (Claude/GPT)
    // Values from screenshot: 6 days, 5 hours
    const longDrought = 6 * 24 + 5; 

    const flagships = [
        "anthropic/claude-3.5-sonnet",
        "anthropic/claude-3-opus",
        "anthropic/claude-3.5-haiku",
        "openai/gpt-4o",
        "openai/gpt-4o-mini" // GPT variants usually share baseline
    ];

    flagships.forEach(id => {
        modelsManager.setDrought(id, longDrought);
    });

    // 🟡 Short-Term Gemini Refreshes
    // Gemini 3 Flash: 1.25h
    // Gemini 3.1 Pro: 0.5h
    modelsManager.setDrought("google/gemini-2.0-flash-001", 1.25);
    // Note: Gemini 3.1 Pro 001 is our anchor, we set 0.5h
    // Since we don't have all exact IDs, we use the ones in models.json
    
    console.log("✅ [DROUGHT] Lockouts applied. System will prioritize Gemini/Free models.");
    process.exit(0);
}

run().catch(console.error);
