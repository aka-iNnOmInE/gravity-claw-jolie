import Database from "better-sqlite3";
import { CronJob } from "cron";
import * as fs from "fs";
import * as path from "path";
// import { executeScheduledTask } from "./bot.js"; // Removed to break circular dependency
import { DateTime } from "luxon"; // cron library uses luxon internally
import { emitDashUpdate } from "./dash-events.js";
import { globalUserSettings } from "./settings.js";

const SAVE_DIR = path.join(process.cwd(), "save");
const DB_PATH = path.join(SAVE_DIR, "scheduler.sqlite");

export interface ScheduledTask {
    id: number;
    name: string;
    cron_expr: string;
    prompt: string;
    is_active: number; // 0 or 1
    created_at: string;
}

let db: Database.Database;

// Keep track of running cron jobs in memory
const activeJobs = new Map<number, CronJob>();

// ─── Database Initialization ─────────────────────────────────────────────────

export function getSchedulerDB(): Database.Database {
    if (!db) {
        if (!fs.existsSync(SAVE_DIR)) {
            fs.mkdirSync(SAVE_DIR, { recursive: true });
        }

        db = new Database(DB_PATH, { timeout: 5000 });
        db.pragma("journal_mode = WAL");

        db.exec(`
            CREATE TABLE IF NOT EXISTS scheduled_tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                cron_expr TEXT NOT NULL,
                prompt TEXT NOT NULL,
                is_active INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
    }
    return db;
}

// ─── Task Management ─────────────────────────────────────────────────────────

export function addScheduledTask(name: string, cronExpr: string, prompt: string): ScheduledTask {
    const database = getSchedulerDB();
    const info = database.prepare(`
        INSERT INTO scheduled_tasks (name, cron_expr, prompt)
        VALUES (?, ?, ?)
    `).run(name, cronExpr, prompt);

    const task = getTaskById(Number(info.lastInsertRowid));
    if (task) {
        startJob(task);
    }
    return task!;
}

export function getTaskById(id: number): ScheduledTask | undefined {
    const database = getSchedulerDB();
    return database.prepare(`SELECT * FROM scheduled_tasks WHERE id = ?`).get(id) as ScheduledTask | undefined;
}

export function getAllTasks(): ScheduledTask[] {
    const database = getSchedulerDB();
    return database.prepare(`SELECT * FROM scheduled_tasks ORDER BY created_at ASC`).all() as ScheduledTask[];
}

export function removeScheduledTask(id: number): boolean {
    const database = getSchedulerDB();
    const result = database.prepare(`DELETE FROM scheduled_tasks WHERE id = ?`).run(id);
    
    // Stop the running job if it exists
    if (activeJobs.has(id)) {
        activeJobs.get(id)!.stop();
        activeJobs.delete(id);
    }
    
    return result.changes > 0;
}

export function toggleTask(id: number, isActive: boolean): boolean {
    const database = getSchedulerDB();
    const result = database.prepare(`UPDATE scheduled_tasks SET is_active = ? WHERE id = ?`).run(isActive ? 1 : 0, id);
    
    if (result.changes > 0) {
        // Broadcast update to dashboard
        const cronTasks = getAllTasks().filter(t => t.is_active === 1);
        emitDashUpdate({ cronTasks });

        const task = getTaskById(id);
        if (task) {
            if (isActive) {
                startJob(task);
            } else {
                if (activeJobs.has(id)) {
                    activeJobs.get(id)!.stop();
                    activeJobs.delete(id);
                }
            }
        }
    }
    
    return result.changes > 0;
}

/**
 * Validates if the new cron expression collides (spaced < 5 mins) with existing tasks.
 * Returns an object with { valid: boolean, reason?: string, alternative?: string }
 */
export function validateCronSpacing(cronExpr: string): { valid: boolean; reason?: string; alternative?: string } {
    try {
        const testJob = new CronJob(cronExpr, () => {});
        const nextDate = testJob.nextDate().toJSDate();
        const nextTimestamp = nextDate.getTime();

        const allTasks = getAllTasks().filter(t => t.is_active === 1);
        const MIN_SPACING_MS = 5 * 60 * 1000;

        for (const task of allTasks) {
            try {
                const existingJob = new CronJob(task.cron_expr, () => {});
                const existingNext = existingJob.nextDate().toJSDate().getTime();

                const diff = Math.abs(nextTimestamp - existingNext);
                if (diff < MIN_SPACING_MS) {
                    const diffMins = Math.ceil(diff / 60000);
                    const alt = findAlternativeTime(nextDate, allTasks);
                    return {
                        valid: false,
                        reason: `Kollision mit "${task.name}" (Abstand nur ${diffMins} Min).`,
                        alternative: alt
                    };
                }
            } catch { continue; }
        }

        return { valid: true };
    } catch (err: any) {
        return { valid: false, reason: `Ungültiger Cron-Ausdruck: ${err.message}` };
    }
}

function findAlternativeTime(baseDate: Date, existingTasks: ScheduledTask[]): string {
    // Basic strategy: shift by 5 minutes until it fits
    let current = DateTime.fromJSDate(baseDate);
    const MIN_SPACING_MS = 5 * 60 * 1000;

    for (let i = 1; i <= 12; i++) { // try up to 1 hour
        current = current.plus({ minutes: 5 });
        const currentTs = current.toMillis();
        let collision = false;

        for (const task of existingTasks) {
            try {
                const job = new CronJob(task.cron_expr, () => {});
                const next = job.nextDate().toJSDate().getTime();
                if (Math.abs(currentTs - next) < MIN_SPACING_MS) {
                    collision = true;
                    break;
                }
            } catch { continue; }
        }

        if (!collision) {
            // Convert current back to cron (minutes hour dayOfMonth month dayOfWeek)
            return `${current.minute} ${current.hour} * * *`;
        }
    }
    return "Kein Slot in der nächsten Stunde gefunden.";
}

// ─── Execution Logic ────────────────────────────────────────────────────────

function startJob(task: ScheduledTask) {
    // If it's already running, stop it first to prevent duplicates
    if (activeJobs.has(task.id)) {
        activeJobs.get(task.id)!.stop();
    }

    try {
        const job = new CronJob(
            task.cron_expr,
            async () => {
                console.log(`\n⏰ [SCHEDULER] Triggered task #${task.id}: "${task.name}"`);
                try {
                    const { executeScheduledTask } = await import("./bot.js");
                    await executeScheduledTask(`[SYSTEM TRIGGER: Scheduled task "${task.name}"]\nUser requested this automated task:\n${task.prompt}`, task.name);
                } catch (err) {
                    console.error(`❌ [SCHEDULER] Failed to execute task #${task.id}:`, err);
                }
            },
            null,
            true, // Start right now
            Intl.DateTimeFormat().resolvedOptions().timeZone // Use local timezone
        );

        activeJobs.set(task.id, job);
        console.log(`  ⏱️ Scheduled "${task.name}" (${task.cron_expr})`);
    } catch (err) {
        console.error(`❌ [SCHEDULER] Invalid cron expression for task #${task.id} (${task.cron_expr}):`, err);
    }
}

export function startScheduler(client?: any) {
    console.log("  🕒 Starting background task scheduler...");
    const tasks = getAllTasks();
    let loaded = 0;

    for (const task of tasks) {
        if (task.is_active === 1) {
            startJob(task);
            loaded++;
        }
    }

    // Initial broadcast to dashboard
    emitDashUpdate({ cronTasks: tasks.filter(t => t.is_active === 1) });

    console.log(`  ✅ Loaded ${loaded} active scheduled tasks.`);


    
    // 🕵️ Nightly Model Scouting (Every day at 03:00 AM)
    // This ensures Jolie always has fresh scoring data to pick the BEST/CHEAPEST models.
    new CronJob("0 3 * * *", async () => {
        console.log("🚀 [SCHEDULER] Starting automated nightly model scouting (03:00 AM)...");
        try {
            const { modelScout } = await import("./model_scout.js");
            const { modelsManager } = await import("./models_manager.js");
            
            // 🕵️ Dynamic Budget-Aware Scouting
            const settings = Object.values(globalUserSettings)[0] || { maxInputPrice: 0.50 };
            const currentLimit = settings.maxInputPrice || 0.50;

            const candidates = modelsManager.getAllModels()
                .filter((m: any) => m.inputPrice === 0 || (m.inputPrice && m.inputPrice <= currentLimit))
                .map((m: any) => m.id);

            for (const modelId of candidates) {
                await modelScout.scoutModel(modelId);
                // small delay between models to avoid spam
                await new Promise(r => setTimeout(r, 2000));
            }
            console.log("✅ [SCHEDULER] Automated nightly scouting finished.");
        } catch (err: any) {
            console.error("❌ [SCHEDULER] Nightly scouting failed:", err.message);
        }
    }, null, true, Intl.DateTimeFormat().resolvedOptions().timeZone);

    // 📰 Daily Digest (Every day at 04:00 AM)
    if (client) {
        new CronJob("0 4 * * *", async () => {
            console.log("📰 [SCHEDULER] Starting automated Daily Digest Waterfall (04:00 AM)...");
            try {
                const { DailyDigest } = await import("./daily_digest.js");
                const now = Date.now();
                // Report for the last 24 hours
                const startTime = now - 24 * 60 * 60 * 1000;
                const { config } = await import("./config.js");
                const adminUserId = Array.from(config.allowedUserIds)[0];
                await DailyDigest.dispatch(client, startTime, now, adminUserId);
            } catch (err: any) {
                console.error("❌ [SCHEDULER] Daily Digest failed:", err.message);
            }
        }, null, true, Intl.DateTimeFormat().resolvedOptions().timeZone);
    }

    // 📜 Periodic Historical Backfill (Every 60 minutes)
    if (client) {
        const runBackfill = async () => {
            try {
                const { ChroniclerService } = await import("./chronicler_service.js");
                const { getChatLoggerDB } = await import("./chat_logger.js");
                const db = getChatLoggerDB();
                const jobs = db.prepare("SELECT chat_id, chat_title FROM backfill_jobs WHERE status = 'idle'").all() as any[];
                
                for (const job of jobs) {
                    try {
                        await ChroniclerService.getInstance().runHistoricalBatch(client, job.chat_id);
                    } catch (jobErr: any) {
                        // 🛡️ Mark individual broken jobs as failed (e.g. CHANNEL_INVALID)
                        const msg = jobErr.message || "";
                        if (msg.includes("CHANNEL_INVALID") || msg.includes("CHAT_ID_INVALID") || msg.includes("PEER_ID_INVALID")) {
                            console.error(`❌ [SCHEDULER] Backfill job ${job.chat_id} (${job.chat_title || "?"}) has invalid channel — marking as failed.`);
                            db.prepare(`UPDATE backfill_jobs SET status = 'failed' WHERE chat_id = ?`).run(job.chat_id);
                        } else {
                            console.error(`❌ [SCHEDULER] Backfill job ${job.chat_id} failed:`, msg);
                        }
                    }
                }
            } catch (err: any) {
                console.error("❌ [SCHEDULER] Historical backfill failed:", err.message);
            }
        };

        setInterval(runBackfill, 60 * 60 * 1000);
        // Trigger once at startup after a small delay
        setTimeout(runBackfill, 5000);
    }
}
