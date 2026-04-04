// Shim for Node.js environment compatibility (v2.26.x requirements)
if (typeof (global as any).self === "undefined") {
    (global as any).self = global;
}

import { config } from "./config.js";
import { client, startClient } from "./bot.js";
import { diagnostics } from "./diagnostics.js";
import * as fs from "fs";
import * as path from "path";

console.log("🚀 Starting Project Gravity Claw...");
console.log("🔥 [SYSTEM] FORCING RELOAD - DOCUMENT ROUTING ENABLED");

import { performIntegratedAudit } from "./integrity_check.js";
import { HeartbeatEngine } from "./heartbeat_engine.js";
import { startWebServer } from "./web-server.js";
import { startScheduler } from "./scheduler.js";

export let startupAuditResult: { success: boolean; results: string[] } | null = null;

const LOCK_FILE = path.join(process.cwd(), "save", "bot.lock");

let heartbeatInterval: NodeJS.Timeout | null = null;

async function acquireLock() {
    const PORT = Number(process.env.PORT) || 3000;

    const startHeartbeat = () => {
        heartbeatInterval = setInterval(() => {
            try {
                fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: Date.now() }));
            } catch (e) {
                console.error("  ⚠️ [LOCK] Failed to update heartbeat:", e instanceof Error ? e.message : String(e));
            }
        }, 30000);
    };

    const tryTakeLock = async (isRetry = false): Promise<boolean> => {
        try {
            // Atomic creation with 'wx' flag
            fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: Date.now() }), { flag: 'wx' });
            return true;
        } catch (err: any) {
            if (err.code === "EEXIST") {
                try {
                    const content = fs.readFileSync(LOCK_FILE, "utf-8");
                    const lock = JSON.parse(content);
                    const oldPid = lock.pid;
                    const lastHeartbeat = lock.heartbeat;
                    const now = Date.now();
                    
                    // ─── Phase 1: Standard Stale/Zombie Check ──────────────────────
                    const isRunning = await diagnostics.isProcessRunning(oldPid);
                    const isStale = (now - lastHeartbeat) > 90000; // 90s threshold
                    
                    if (!isRunning || isStale) {
                        const reason = !isRunning ? `PID ${oldPid} not running` : `stale heartbeat (${Math.round((now - lastHeartbeat)/1000)}s)`;
                        console.log(`  🕯️ [LOCK] Clearing orphaned lock: ${reason}`);
                        fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: now }));
                        return true;
                    }
                    
                    // ─── Phase 2: Automated Self-Healing (Handoff) ─────────────────
                    // NEW: If the old process is alive, check if it also owns the bot's PORT.
                    // If it does, and we are starting a new instance, it's a redundant ghost.
                    const portPid = await diagnostics.getPidOnPort(PORT);
                    if (portPid === oldPid) {
                        console.warn(`\n  🛡️ [LOCK] Automated Rescue: Redundant process (PID: ${oldPid}) detected on Port ${PORT}.`);
                        console.warn(`  🛡️ [LOCK] Terminating ghost instance to liberate resources...`);
                        
                        const killed = await diagnostics.killProcess(oldPid);
                        if (killed) {
                            console.log(`  ✅ [LOCK] Blockade cleared. Waiting for socket liberation...`);
                            await new Promise(r => setTimeout(r, 2000)); // Grace period
                            fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: Date.now() }));
                            return true;
                        } else {
                            console.error(`  ❌ [LOCK] Automated Rescue failed. Manual intervention required.`);
                        }
                    }
                    
                    if (!isRetry) {
                        console.error(`\n❌ [LOCK] FAILURE: Another instance (PID: ${oldPid}) is active.`);
                        process.exit(1);
                    }
                } catch (pErr) {
                    // If JSON is corrupt or file is locked, allow overwrite after a short wait
                    if (!isRetry) {
                        console.warn("  ⚠️ [LOCK] Lock file corrupt or inaccessible. Retrying in 2s...");
                        return false;
                    }
                    fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: Date.now() }));
                    return true;
                }
            }
            return false;
        }
    };

    const success = await tryTakeLock();
    if (!success) {
        // Staggered Retry to resolve race conditions
        await new Promise(r => setTimeout(r, 2000));
        const retrySuccess = await tryTakeLock(true);
        if (!retrySuccess) process.exit(1);
    }
    
    // Verifying ownership after a short delay (Anti-Race-Condition)
    await new Promise(r => setTimeout(r, 500));
    try {
        const check = JSON.parse(fs.readFileSync(LOCK_FILE, "utf-8"));
        if (check.pid !== process.pid) {
            console.error("❌ [LOCK] RACE CONDITION: Another process took the lock during startup.");
            process.exit(1);
        }
    } catch (e) {}
    
    startHeartbeat();
}

function releaseLock() {
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    if (fs.existsSync(LOCK_FILE)) {
        try {
            const content = fs.readFileSync(LOCK_FILE, "utf-8");
            const lock = JSON.parse(content);
            if (lock.pid === process.pid) {
                fs.unlinkSync(LOCK_FILE);
            }
        } catch (e) {
            // Ignore clean errors
        }
    }
}

async function boot() {
    try {
        await acquireLock();
        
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
        
        const { cleanupOldGroupMessages } = await import("./chat_logger.js");
        cleanupOldGroupMessages(7);

        console.log("  🛡️ [BOOT] Performing Integrated SQLite Audit...");
        startupAuditResult = await performIntegratedAudit();
        if (startupAuditResult.success) {
            console.log("  ✅ [BOOT] All vital databases are healthy.");
        } else {
            console.warn("  🚨 [BOOT] Integrity mismatch detected!");
            startupAuditResult.results.forEach(r => {
                if (!r.includes(": OK")) console.warn(`    -> ${r}`);
            });
            console.warn("  🛠️ [BOOT] Resilience Mode: Continuing startup despite errors.");
        }

        await startClient(startupAuditResult);
        
        const { startScheduler } = await import("./scheduler.js");
        startScheduler(client);

        const PORT = Number(process.env.PORT) || 3000;
        console.log(`🚀 [BOOT] Checking Port ${PORT} status...`);
        const portPid = await diagnostics.getPidOnPort(PORT);
        if (portPid) {
            if (portPid === process.pid) {
                console.log("✅ [BOOT] Port 3000 already owned by me.");
            } else {
                console.log(`⚠️ [BOOT] Port 3000 occupied by PID ${portPid}. Attempting rescue...`);
                const success = await diagnostics.killProcess(portPid);
                if (success) {
                    console.log("✅ [BOOT] Blocking process termintated. Port liberated.");
                } else {
                    console.warn("❌ [BOOT] Could not liberate Port 3000. Subsequent startup may fail.");
                }
            }
        }

        // 5. Start Web Dashboard
        startWebServer(client);

        // Start autonomous model scouting (Migrated to MaintenanceManager with Idle-Detection)
        // import("./orchestrator.js").then(m => m.startScoutingLoop(client));
    } catch (err) {
        console.error("❌ Failed to start Gravity Claw:", err);
        process.exit(1);
    }
}

// ─── Graceful Shutdown ──────────────────────────────────────────────────────

function shutdown(signal: string) {
    console.log(`\n👋 Received ${signal}. Shutting down...`);
    HeartbeatEngine.getInstance().stop();
    releaseLock();
    if (client) client.disconnect();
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

boot();


