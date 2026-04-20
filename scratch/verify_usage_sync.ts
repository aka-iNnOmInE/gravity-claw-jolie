import { syncSessionUsage } from "../src/token_tracker.js";
import { dashEvents } from "../src/dash-events.js";

console.log("[TEST] Starting Sync Verification...");

dashEvents.on("dash_update", (data) => {
    if (data.quotaAnalytics) {
        console.log("o. [SYNC SUCCESS] Quota Analytics received:");
        console.log(JSON.stringify(data.quotaAnalytics.THINKING, null, 2));
        
        const cost = data.quotaAnalytics.THINKING.cost;
        if (cost > 3.0) {
            console.log("\nYs [VERIFIED] Cost is correctly aggregated (> $3.00)");
            process.exit(0);
        } else {
            console.error("\n?O [FAILED] Cost is still too low: $" + cost);
            process.exit(1);
        }
    }
});

syncSessionUsage().catch(err => {
    console.error("?O [ERROR] Sync failed:", err);
    process.exit(1);
});

setTimeout(() => {
    console.error("?O [TIMEOUT] No dash_update event received within 10s");
    process.exit(1);
}, 10000);
