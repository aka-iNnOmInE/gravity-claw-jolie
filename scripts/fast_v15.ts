import { client, startClient, executeScheduledTask } from "../src/bot.js";
import { config } from "../src/config.js";
import { FragmentService } from "../src/fragment_service.js";
import { getTaskById } from "../src/scheduler.js";
import Database from "better-sqlite3";
import path from "path";

async function runFast() {
    console.log("🚀 Running FAST Manual Newsletter (v4.15) - Sync-Bypass...");
    process.env.NON_INTERACTIVE = "true";

    try {
        const DB_PATH = path.resolve(process.cwd(), "save/group_logs.sqlite");
        const db = new Database(DB_PATH);
        console.log("🧹 Clearing old fragments...");
        db.prepare("DELETE FROM newsletter_fragments").run();

        console.log("🔌 Initializing client...");
        await startClient(); 
        console.log("✅ Jolie initialized.");

        const fragService = FragmentService.getInstance();
        const now = new Date();
        
        console.log("🧱 Generating Fragments from DB (Last 24h)...");
        for (let i = 6; i >= 1; i--) {
            const start = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
            const end = new Date(now.getTime() - (i - 1) * 4 * 60 * 60 * 1000);
            console.log(`  🔍 Fragment ${7-i}/6: ${start.toISOString()} to ${end.toISOString()}...`);
            await fragService.generateFragment(start, end);
            console.log(`  ✅ Fragment ${7-i} done.`);
        }

        console.log("🗞️ Final Assembly (v4.15)...");
        const task = getTaskById(17);
        if (!task) throw new Error("Task #17 (Newsletter) not found!");
        
        await executeScheduledTask(task.prompt, task.name);
        console.log("✨ FAST run COMPLETE.");

    } catch (e: any) {
        console.error("❌ FAST run failed:", e.message);
    }
    process.exit(0);
}

runFast();
