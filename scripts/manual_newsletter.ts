import { client, startClient, executeScheduledTask } from "../src/bot.js";
import { config } from "../src/config.js";
import { FragmentService } from "../src/fragment_service.js";
import { getTaskById } from "../src/scheduler.js";
import Database from "better-sqlite3";
import path from "path";

async function runManual() {
    console.log("🚀 Running Streamlined Manual Newsletter (v4.13)...");
    process.env.NON_INTERACTIVE = "true";

    try {
        const DB_PATH = path.resolve(process.cwd(), "save/group_logs.sqlite");
        const db = new Database(DB_PATH);
        console.log("🧹 Clearing old fragments...");
        db.prepare("DELETE FROM newsletter_fragments").run();

        await startClient();
        console.log("✅ Jolie initialized.");

        const fragService = FragmentService.getInstance();
        const now = new Date();
        
        // Generate fragments for last 24 hours in 4h blocks
        console.log("🧱 Generating Fragments (Last 24h)...");
        for (let i = 6; i >= 1; i--) {
            const start = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
            const end = new Date(now.getTime() - (i - 1) * 4 * 60 * 60 * 1000);
            await fragService.generateFragment(start, end);
        }

        console.log("🗞️ Final Assembly (v4.13)...");
        const task = getTaskById(17);
        if (!task) throw new Error("Task #17 (Newsletter) not found!");
        
        await executeScheduledTask(task.prompt, task.name);
        console.log("✨ Manual run COMPLETE.");

    } catch (e: any) {
        console.error("❌ Manual run failed:", e.message);
    }
    process.exit(0);
}

runManual();
