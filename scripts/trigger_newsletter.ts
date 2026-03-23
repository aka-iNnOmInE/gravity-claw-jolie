import { executeScheduledTask, startClient } from "../src/bot.js";
import { getTaskById } from "../src/scheduler.js";

/**
 * Manual trigger for the Newsletter Task (ID 17).
 */
async function trigger() {
    console.log("🚀 Powering up the EUC Dorfzeitung...");
    await startClient();
    
    const task = getTaskById(17);
    if (!task) {
        console.error("❌ Task #17 not found!");
        process.exit(1);
    }
    
    console.log(`Triggering: ${task.name}`);
    await executeScheduledTask(task.prompt, task.name);
    
    console.log("✨ Newsletter sent!");
    process.exit(0);
}

trigger().catch(err => console.error(err));
