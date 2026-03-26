import { startClient, executeScheduledTask } from "./src/bot.js";
import { NewsletterStager } from "./src/newsletter_stager.js";
import { client } from "./src/bot.js";

async function runMissingNewsletter() {
    console.log("🚀 [RE-RUN] Attempting to recover today's 06:00 AM Newsletter...");
    
    try {
        await startClient();
        console.log("📍 [RE-RUN] Client ready. Starting Phase 1 & 2 (Staging Facts)...");

        // Force a fresh staging of facts anchored to 06:00 AM
        const stager = NewsletterStager.getInstance();
        await stager.prepare(client);

        console.log("📍 [RE-RUN] Facts staged. Starting Phase 3 (Generation & Dispatch)...");

        const prompt = "Generiere den Newsletter basierend auf den Fakten der letzten 24h (Fenster bis heute 06:00 Uhr). Nutze das professionelle Layout mit Headlines und Stichpunkten. Sende ihn direkt an Heinz.";
        await executeScheduledTask(prompt, "Newsletter");

        console.log("✅ [RE-RUN] Recovered Newsletter should be sent now.");
        process.exit(0);
    } catch (err) {
        console.error("❌ [RE-RUN] Recovery failed:", err);
        process.exit(1);
    }
}

runMissingNewsletter();
