import { HistoryService } from "../history_service.js";
import { client, startClient, executeScheduledTask } from "../bot.js";
import { config } from "../config.js";
import { FragmentService } from "../fragment_service.js";
import { getTaskById } from "../scheduler.js";

async function runPipeline() {
    console.log("🚀 Starting unified Newsletter Pipeline...");
    
    try {
        await startClient();
        console.log("✅ Authenticated.");

        // 1. Catch-up (Excluding Private Office is handled in FragmentService, 
        // but here we just ensure logs are there for all monitored groups)
        console.log("📥 Phase 1: Catch-up...");
        await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);

        // 2. Fragment Generation (4-hour blocks for last 24h)
        console.log("🧱 Phase 2: Fragment Generation...");
        const fragService = FragmentService.getInstance();
        const now = new Date();
        for (let i = 6; i >= 1; i--) {
            const start = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
            const end = new Date(now.getTime() - (i - 1) * 4 * 60 * 60 * 1000);
            console.log(`   - Generating fragment: ${start.toLocaleTimeString()} - ${end.toLocaleTimeString()}`);
            await fragService.generateFragment(start, end);
        }

        // 3. Final Assembly
        console.log("🗞️ Phase 3: Final Assembly & Delivery...");
        const task = getTaskById(17);
        if (!task) throw new Error("Task #17 not found!");
        
        console.log(`   - Triggering task #17 for recipients: ${[...config.newsletterRecipientIds].join(", ")}`);
        await executeScheduledTask(task.prompt, task.name);
        
        console.log("✨ Newsletter pipeline execution call finished. Checking logs for send state...");

    } catch (e) {
        console.error("❌ Pipeline failed:", e);
    }
    process.exit(0);
}

runPipeline().catch(err => {
    console.error(err);
    process.exit(1);
});
