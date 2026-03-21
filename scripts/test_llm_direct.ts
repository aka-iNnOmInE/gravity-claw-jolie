
import { chat } from "../src/llm.js";
import { modelsManager } from "../src/models_manager.js";

async function testDirect() {
    console.log("🧪 testing LLM Direct...");
    const model = modelsManager.getBestModel(new Set(), false);
    console.log(`📡 Using model: ${model}`);

    try {
        const response = await chat(
            [{ role: "user", content: "Hallo Jolie, bist du online? Antworte kurz." }],
            "Du bist Jolie, eine hilfreiche KI-Assistentin.",
            [],
            model
        );

        console.log("✅ Response received:");
        console.log(JSON.stringify(response, null, 2));
    } catch (err: any) {
        console.error("❌ LLM Case failed:");
        console.error(err.message);
        if (err.response) {
            console.error("Response data:", err.response.data);
        }
    }
}

testDirect().catch(console.error);
