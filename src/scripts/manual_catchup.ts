import { HistoryService } from "../history_service.js";
import { client, startClient } from "../bot.js";
import { config } from "../config.js";

async function catchup() {
    console.log("🚀 Starting manual catch-up for newsletter groups...");
    try {
        await startClient();
        await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);
        console.log("✅ Catch-up complete.");
    } catch (e) {
        console.error("❌ Catch-up failed:", e);
    }
    process.exit(0);
}

catchup().catch(err => {
    console.error(err);
    process.exit(1);
});
