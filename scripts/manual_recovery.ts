import { startClient, executeScheduledTask, client } from "./src/bot.ts";

async function run() {
    console.log("🚀 [RECOVERY] Starting manual task execution...");
    try {
        await startClient();
        console.log("🔗 [RECOVERY] Client connected. Triggering Summary...");
        await executeScheduledTask(
            "Erstelle eine tägliche Zusammenfassungs-Nachricht (Newsletter) basierend auf den Telegram-Gruppen der letzten 24 Stunden.",
            "Manuelle Zusammenfassung (Nachholung)"
        );
        console.log("✅ [RECOVERY] task finished successfully.");
    } catch (err) {
        console.error("❌ [RECOVERY] failed:", err);
    } finally {
        await client.disconnect();
        process.exit(0);
    }
}

run();
