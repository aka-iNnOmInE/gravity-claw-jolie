import { buildSystemPrompt } from "./src/prompt.js";
try {
    console.log("🚀 Testing System Prompt Injection...");
    const prompt = buildSystemPrompt("test");
    if (prompt.includes("SYSTEM SITUATIONAL AWARENESS")) {
        console.log("✅ Success: Situational Awareness block found in prompt!");
        // Print the block for verification
        const lines = prompt.split("\n");
        const startIndex = lines.findIndex(l => l.includes("SYSTEM SITUATIONAL AWARENESS"));
        console.log(lines.slice(startIndex, startIndex + 15).join("\n"));
    } else {
        console.error("❌ Failure: Situational Awareness block NOT found!");
    }
} catch (e: any) {
    console.error("❌ Error during prompt building:", e.message);
    if (e.stack) console.error(e.stack);
}
