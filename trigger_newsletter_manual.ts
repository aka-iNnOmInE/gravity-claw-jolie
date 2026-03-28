import { client, startClient, executeScheduledTask } from "./src/bot.js";

async function runManualNewsletter() {
    console.log("🚀 [MANUAL TRIGGER] Waking up Jolie for Newsletter dispatch...");
    
    try {
        // We use startClient to ensure the session is loaded and connection is up
        // Note: This might trigger the interactive login if session is missing,
        // but it should use the existing session string.
        await startClient();
        
        console.log("🚀 [MANUAL TRIGGER] Client ready. Phase 1: Staging (06:00 Anchor)...");
        await executeScheduledTask("Vorbereitung (Newsletter)", "Vorbereitung (Newsletter)");
        
        console.log("🚀 [MANUAL TRIGGER] Phase 2: Dispatch (Newsletter Task)...");
        const prompt = "Generiere den Newsletter basierend auf den Fakten der letzten 24h...";
        await executeScheduledTask(prompt, "Newsletter");
        
        console.log("✅ [MANUAL TRIGGER] Newsletter task execution finished.");
        process.exit(0);
    } catch (err) {
        console.error("❌ [MANUAL TRIGGER] Execution failed:", err);
        process.exit(1);
    }
}

runManualNewsletter();
