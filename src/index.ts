import { config } from "./config.js";
import { client, startClient } from "./bot.js";
import { logInteraction } from "./logger.js";
import { diagnostics } from "./diagnostics.js";
import * as fs from "fs";
import * as path from "path";

const LOCK_FILE = path.join(process.cwd(), "save", "bot.lock");

// ─── Singleton Lock ─────────────────────────────────────────────────────────

function acquireLock() {
    try {
        const fd = fs.openSync(LOCK_FILE, "wx");
        fs.writeSync(fd, process.pid.toString());
        fs.closeSync(fd);
    } catch (err: any) {
        if (err.code === "EEXIST") {
            try {
                const pidStr = fs.readFileSync(LOCK_FILE, "utf-8");
                const oldPid = parseInt(pidStr);
                
                // If the old PID is not running, overwrite the stale lock
                if (!diagnostics.isProcessRunning(oldPid)) {
                    console.log(`  🕯️ Stale lock file found (PID ${oldPid} not running). Overwriting...`);
                    fs.writeFileSync(LOCK_FILE, process.pid.toString());
                    return;
                }

                console.error(`\n❌ ERROR: Another instance is already running (PID: ${oldPid}).`);
            } catch {
                console.error(`\n❌ ERROR: Another instance is already running.`);
            }
            console.error(`If you are sure it's dead, delete ${LOCK_FILE} and try again.`);
            process.exit(1);
        }
        throw err;
    }
}

function releaseLock() {
    if (fs.existsSync(LOCK_FILE)) {
        const pid = fs.readFileSync(LOCK_FILE, "utf-8");
        if (pid === process.pid.toString()) {
            fs.unlinkSync(LOCK_FILE);
        }
    }
}

acquireLock();

// ─── Startup ────────────────────────────────────────────────────────────────

console.log(`
  ╔═══════════════════════════════════════╗
  ║         🪐 GRAVITY CLAW v0.2         ║
  ║   Lean • Secure • Fully Understood   ║
  ║        ── Userbot Edition ──         ║
  ╚═══════════════════════════════════════╝
`);

console.log(`  Model:      ${config.model}`);
console.log(`  Max iters:  ${config.maxAgentIterations}`);
console.log(`  Allowed:    ${[...config.allowedUserIds].join(", ")}`);
console.log(`  Mode:       Telegram MTProto userbot (long-polling)`);

import { cleanupOldGroupMessages } from "./chat_logger.js";
cleanupOldGroupMessages(7); // Keep last 7 days of group chat logs

console.log();

// ─── Graceful Shutdown ──────────────────────────────────────────────────────

function shutdown(signal: string) {
    console.log(`\n👋 Received ${signal}. Shutting down...`);
    releaseLock();
    client.disconnect();
    process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ─── Global Error Handling (Post-Mortem) ───────────────────────────────────

process.on("uncaughtException", (err) => {
    diagnostics.handleFatalError("uncaughtException", err);
    releaseLock();
});

process.on("unhandledRejection", (reason) => {
    diagnostics.handleFatalError("unhandledRejection", reason);
    releaseLock();
});

// ─── Start Userbot & Scheduler ──────────────────────────────────────────────

import { startScheduler } from "./scheduler.js";
import { startWebServer } from "./web-server.js";

async function boot() {
    try {
        await startClient();
        startScheduler();
        startWebServer();
    } catch (err) {
        console.error("❌ Failed to start Gravity Claw:", err);
        process.exit(1);
    }
}

boot();
