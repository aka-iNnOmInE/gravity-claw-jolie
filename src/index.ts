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
        // cleanupOldGroupMessages(7); // 🛡️ [MIGRATION] Deaktiviert bis April 2024 erreicht ist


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

        // 🛡️ [V17.1] SOVEREIGN SESSION STATE – Single Source of Truth for all Agents
        // Writes save/session_state.md on every boot. Flash MUST read this file first.
        try {
            const DB = (await import("better-sqlite3")).default;
            const logsDb = new DB(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
            const memDb  = new DB(path.join(process.cwd(), "save", "memory.sqlite"),     { readonly: true });

            interface ChannelRow { chat_id: string; chat_title: string; max_msg: string; max_fact: string; fact_count: number; }
            // 🛡️ [FIX] Two separate fast queries instead of slow cross-DB JOIN.
            // user_facts lives in memory.sqlite, group_logs in group_logs.sqlite.
            const chatIds = ['-1001323459693','-1001902304481','-1002420417981','-1001780819425'];

            // Query 1: Get latest message per channel (fast, indexed)
            const msgRows = logsDb.prepare(`
                SELECT chat_id, chat_title, MAX(timestamp) as max_msg
                FROM group_logs
                WHERE chat_id IN (${chatIds.map(() => '?').join(',')})
                GROUP BY chat_id
            `).all(...chatIds) as { chat_id: string; chat_title: string; max_msg: string }[];

            // Query 2: Get fact stats per channel from memory.sqlite (fast, indexed)
            const factRows = memDb.prepare(`
                SELECT source_chat_id, MAX(created_at) as max_fact, COUNT(id) as fact_count
                FROM user_facts
                WHERE source_chat_id IN (${chatIds.map(() => '?').join(',')})
                GROUP BY source_chat_id
            `).all(...chatIds) as { source_chat_id: string; max_fact: string; fact_count: number }[];

            // Merge results
            const factMap = new Map(factRows.map(f => [f.source_chat_id, f]));
            const channels: ChannelRow[] = msgRows.map(m => {
                const f = factMap.get(m.chat_id);
                return {
                    chat_id: m.chat_id,
                    chat_title: m.chat_title,
                    max_msg: m.max_msg,
                    max_fact: f?.max_fact || "",
                    fact_count: f?.fact_count || 0,
                };
            });

            const whitelist = JSON.parse(
                fs.readFileSync(path.join(process.cwd(), "save", "newsletter_whitelist.json"), "utf-8")
            );

            const standingOrders = fs.existsSync(path.join(process.cwd(), "AGENT_STANDING_ORDERS.md"))
                ? "✅ AGENT_STANDING_ORDERS.md vorhanden – MUSS gelesen werden."
                : "❌ AGENT_STANDING_ORDERS.md FEHLT – sofort anlegen!";

            const now = new Date().toISOString();
            let md = `# SESSION STATE – Gravity Claw\n`;
            md += `*Automatisch generiert beim Bot-Start: ${now}*\n`;
            md += `*Diese Datei ist die einzige verlässliche Wahrheit über den aktuellen System-Zustand.*\n\n`;
            md += `---\n\n`;
            md += `## Governance\n`;
            md += `${standingOrders}\n\n`;
            md += `---\n\n`;
            md += `## Newsletter Whitelist (Wer bekommt den Newsletter?)\n`;
            md += `| ID | Name | Hinzugefügt |\n|---|---|---|\n`;
            for (const r of whitelist.recipients) {
                md += `| ${r.id} | ${r.name} | ${r.addedAt} |\n`;
            }
            md += `\n> ⚠️ NUR diese IDs dürfen den Newsletter erhalten. KEINE anderen.`;
            md += `\n\n---\n\n`;
            md += `## Migrations-Status (Alle 4 Kanäle)\n`;
            md += `| Kanal | Chat-ID | Letzte Aktivität | Letzter Lernschritt | Fakten | Status |\n`;
            md += `|---|---|---|---|---|---|\n`;
            for (const ch of channels) {
                const lastMsg  = ch.max_msg  ? new Date(ch.max_msg).toISOString()  : "—";
                const lastFact = ch.max_fact ? ch.max_fact : "—";
                const gapMs = ch.max_msg && ch.max_fact
                    ? new Date(ch.max_msg).getTime() - new Date(ch.max_fact).getTime()
                    : null;
                const gapH  = gapMs !== null ? Math.floor(gapMs / 3600000) : null;
                const status = gapH === null ? "❓" : gapH > 24 ? `🛑 ${gapH}h Lücke!` : `✅ (${gapH}h)`;
                md += `| ${ch.chat_title} | ${ch.chat_id} | ${lastMsg} | ${lastFact} | ${ch.fact_count} | ${status} |\n`;
            }
            md += `\n---\n\n`;
            md += `## Offene Aufgaben (Stand ${now.split("T")[0]})\n`;
            md += `- [ ] Phase 2: Watchdog-Härtung (Tail-Gap Prüfung in migration_watchdog.ts)\n`;
            md += `- [ ] Phase 3: Newsletter Fair-Budgeting (750 Zeichen/Kanal + Kanal-Pflichtprüfung)\n`;
            md += `- [ ] NULL-user_id Logging-Bug fixen (bot.ts Zeile ~466 – Fallback auf DB-Lookup)\n\n`;
            md += `---\n\n`;
            md += `## Verifikations-Befehl\n`;
            md += `\`\`\`bash\nnode C:/Users/heinz/.gemini/antigravity/scratch/total_system_audit_v17.cjs\n\`\`\`\n`;

            logsDb.close();
            memDb.close();

            const stateFile = path.join(process.cwd(), "save", "session_state.md");
            fs.writeFileSync(stateFile, md, "utf-8");
            console.log(`  📋 [BOOT] Session State written to save/session_state.md`);
        } catch (stateErr: any) {
            console.warn("  ⚠️ [BOOT] Could not generate session_state.md:", stateErr.message);
        }

        await startClient(startupAuditResult);
        
        // 🫀 [V24.0] HeartbeatEngine aktivieren — war bisher toter Code
        const primaryUserId = Array.from(config.allowedUserIds)[0];
        if (primaryUserId && client) {
            HeartbeatEngine.getInstance().start(client, primaryUserId);
            console.log("  🫀 [BOOT] HeartbeatEngine gestartet (Intervall: 5 Min.)");
        } else {
            console.warn("  ⚠️ [BOOT] Keine primaryUserId oder Client — HeartbeatEngine NICHT gestartet.");
        }

        const { startScheduler } = await import("./scheduler.js");
        startScheduler(client);


        const PORT = Number(process.env.PORT) || 3000;
        console.log(`🚀 [BOOT] Checking Port ${PORT} status...`);
        const portPid = await diagnostics.getPidOnPort(PORT);
        if (portPid) {
            if (portPid === process.pid) {
                console.log(`✅ [BOOT] Port ${PORT} already owned by me.`);
            } else {
                console.log(`⚠️ [BOOT] Port ${PORT} occupied by PID ${portPid}. Attempting rescue...`);
                // 🛡️ [V12.1] Wait for process to be killed and socket released
                const success = await diagnostics.killProcess(portPid);
                if (success) {
                    console.log(`✅ [BOOT] Blocking process terminated. Port ${PORT} liberated.`);
                    await new Promise(r => setTimeout(r, 1000)); // Second grace period
                } else {
                    console.warn(`❌ [BOOT] Could not liberate Port ${PORT}. Subsequent startup may fail.`);
                }
            }
        }


        // 5. Start Web Dashboard with Retry Mechanism (v12.2)
        const startWithRetry = async (retryCount = 0) => {
            try {
                startWebServer(client);
                console.log("✅ [BOOT] Web Dashboard started successfully.");
            } catch (err: any) {
                if (err.code === "EADDRINUSE" && retryCount < 3) {
                    console.warn(`⚠️ [BOOT] Port ${PORT} busy. Retrying in 2s... (${retryCount + 1}/3)`);
                    const owners = await diagnostics.getPidsOnPort(PORT);
                    for (const owner of owners) {
                        if (owner !== process.pid) await diagnostics.killProcess(owner);
                    }
                    await new Promise(r => setTimeout(r, 2000));
                    await startWithRetry(retryCount + 1);
                } else {
                    console.error("❌ [BOOT] Failed to start Web Dashboard:", err.message);
                    // We don't exit here to allow the bot (Telegram) to keep running even without dashboard
                }
            }
        };

        await startWithRetry();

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


