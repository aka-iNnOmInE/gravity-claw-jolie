// Shim for Node.js environment compatibility (v2.26.x requirements)
if (typeof (global as any).self === "undefined") {
    (global as any).self = global;
}

import { config } from "./config.js";

import { client, startClient } from "./bot.js";
import { diagnostics } from "./diagnostics.js";
import * as fs from "fs";
import * as path from "path";

const LOCK_FILE = path.join(process.cwd(), "save", "bot.lock");

let heartbeatInterval: NodeJS.Timeout | null = null;

function acquireLock() {
    const startHeartbeat = () => {
        heartbeatInterval = setInterval(() => {
            try {
                fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: Date.now() }));
            } catch (e) {
                console.error("⚠️ Failed to update lock heartbeat:", e);
            }
        }, 30000);
    };

    try {
        const fd = fs.openSync(LOCK_FILE, "wx");
        const data = JSON.stringify({ pid: process.pid, heartbeat: Date.now() });
        fs.writeSync(fd, data);
        fs.closeSync(fd);
        startHeartbeat();
    } catch (err: any) {
        if (err.code === "EEXIST") {
            try {
                const content = fs.readFileSync(LOCK_FILE, "utf-8");
                const lock = JSON.parse(content);
                const oldPid = lock.pid;
                const lastHeartbeat = lock.heartbeat;
                const now = Date.now();
                const bootTime = diagnostics.getSystemBootTime();
                
                // If the old process is not running OR the heartbeat is stale (> 2 mins)
                // OR the last heartbeat was BEFORE the system boot time, take the lock.
                const isRunning = diagnostics.isProcessRunning(oldPid);
                const isStale = (now - lastHeartbeat) > 120000;
                const wasBeforeBoot = bootTime > 0 && lastHeartbeat < (bootTime - 10000); // 10s grace

                if (!isRunning || isStale || wasBeforeBoot) {
                    const reason = wasBeforeBoot ? "Boot-Inconsistency" : (!isRunning ? `PID ${oldPid} not running` : `stale heartbeat`);
                    console.log(`  🕯️ Stale/Orphaned lock file found (${reason}). Overwriting...`);
                    fs.writeFileSync(LOCK_FILE, JSON.stringify({ pid: process.pid, heartbeat: now }));
                    startHeartbeat();
                } else {
                    console.error(`\n❌ ERROR: Another instance is already running (PID: ${oldPid}, Last Heartbeat: ${new Date(lastHeartbeat).toLocaleTimeString()}).`);
                    console.error(`If you are sure it's dead, delete ${LOCK_FILE} and try again.`);
                    process.exit(1);
                }
            } catch (pErr) {
                console.error(`\n❌ ERROR: Corrupted lock file or another instance is running.`);
                process.exit(1);
            }
            return;
        }
        throw err;
    }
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
cleanupOldGroupMessages(7); 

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
import { VoIPManager } from "./voip-manager.js";

async function boot() {
    try {
        await startClient();
        startScheduler(client);
        startWebServer(client);

        // Start autonomous model scouting
        import("./orchestrator.js").then(m => m.startScoutingLoop(client));

        // Start VoIP Sidecar in the background (TEMPORARILY DISABLED for MTProto debugging)
        /* VoIPManager.getInstance().startSidecar().catch(err => {
            console.error("⚠️ [VOIP] Failed to auto-start sidecar:", err);
        }); */
    } catch (err) {
        console.error("❌ Failed to start Gravity Claw:", err);
        process.exit(1);
    }
}

boot();
