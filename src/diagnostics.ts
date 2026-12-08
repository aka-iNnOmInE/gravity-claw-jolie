import * as fs from "fs";
import * as path from "path";
import { spawn } from "child_process";

const DIAG_LOG = path.join(process.cwd(), "save", "diagnostics.log");
const CRASH_LOG = path.join(process.cwd(), "save", "crash.log");
const LOG_DIR = path.join(process.cwd(), "save", "logs");

// Rotation constants
const MAX_LOG_FILE_MB = 10;
const MAX_LOG_FILES = 30;
const ROTATION_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Standardized system for technical tracing and crash reporting.
 */
class DiagnosticsManager {
    private isHandlingFatalError = false;

    constructor() {
        const dir = path.dirname(DIAG_LOG);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

        // Initial rotation check
        this.rotateLogIfNeeded();
        // Periodic check
        setInterval(() => this.rotateLogIfNeeded(), ROTATION_CHECK_INTERVAL_MS);
    }

    private rotateLogIfNeeded() {
        try {
            // 1. Rotate main diagnostics.log if > MAX_LOG_FILE_MB
            if (fs.existsSync(DIAG_LOG)) {
                const stats = fs.statSync(DIAG_LOG);
                if (stats.size > MAX_LOG_FILE_MB * 1024 * 1024) {
                    this.rotateMainLog(stats);
                }
            }

            // 2. Cleanup old rotated logs in save/logs/ (max MAX_LOG_FILES)
            this.cleanupOldRotatedLogs();
        } catch (e) {
            console.warn("⚠️ [DIAG] Log rotation failed:", e instanceof Error ? e.message : e);
        }
    }

    private rotateMainLog(stats: fs.Stats) {
        const dateStr = new Date().toISOString().split('T')[0];
        const archivePath = path.join(LOG_DIR, `diagnostics-${dateStr}.log`);
        
        // If today's archive already exists, append with timestamp suffix
        let finalPath = archivePath;
        if (fs.existsSync(archivePath)) {
            const timeSuffix = new Date().toISOString().replace(/[:.]/g, '-').split('T')[1].split('Z')[0];
            finalPath = path.join(LOG_DIR, `diagnostics-${dateStr}_${timeSuffix}.log`);
        }
        
        fs.renameSync(DIAG_LOG, finalPath);
        fs.writeFileSync(DIAG_LOG, `[${new Date().toISOString()}] [SYSTEM] Log rotated. Previous log archived to ${finalPath} (${(stats.size / 1024 / 1024).toFixed(1)} MB)\n`);
        console.log(`🔄 [DIAG] Main log rotated to ${path.basename(finalPath)} (${(stats.size / 1024 / 1024).toFixed(1)} MB)`);
    }

    private cleanupOldRotatedLogs() {
        if (!fs.existsSync(LOG_DIR)) return;
        
        const allLogs = fs.readdirSync(LOG_DIR)
            .filter(f => f.startsWith('diagnostics-') && f.endsWith('.log'))
            .map(f => {
                const full = path.join(LOG_DIR, f);
                try { return { name: f, path: full, mtime: fs.statSync(full).mtimeMs, size: fs.statSync(full).size }; }
                catch { return null; }
            })
            .filter((f): f is { name: string; path: string; mtime: number; size: number } => f !== null)
            .sort((a, b) => b.mtime - a.mtime); // Neueste zuerst

        // Lösche alles über MAX_LOG_FILES
        if (allLogs.length > MAX_LOG_FILES) {
            for (let i = MAX_LOG_FILES; i < allLogs.length; i++) {
                fs.unlinkSync(allLogs[i].path);
                console.log(`🗑️ [DIAG] Old rotated log deleted: ${allLogs[i].name} (${(allLogs[i].size / 1024 / 1024).toFixed(1)} MB)`);
            }
        }

        // Prüfe auch Größe einzelner rotierter Logs (> MAX_LOG_FILE_MB -> split)
        for (const log of allLogs.slice(0, MAX_LOG_FILES)) {
            if (log.size > MAX_LOG_FILE_MB * 1024 * 1024) {
                this.splitLargeRotatedLog(log);
            }
        }
    }

    private splitLargeRotatedLog(log: { name: string; path: string; mtime: number; size: number }) {
        try {
            const content = fs.readFileSync(log.path, 'utf-8');
            const lines = content.split('\n');
            const half = Math.ceil(lines.length / 2);
            
            const part1 = lines.slice(0, half).join('\n');
            const part2 = lines.slice(half).join('\n');
            
            const baseName = log.name.replace('.log', '');
            const timeSuffix = new Date().toISOString().replace(/[:.]/g, '-').split('T')[1].split('Z')[0];
            
            fs.writeFileSync(log.path, part1);
            const newPath = path.join(LOG_DIR, `${baseName}_part2_${timeSuffix}.log`);
            fs.writeFileSync(newPath, part2);
            
            console.log(`✂️ [DIAG] Split large rotated log: ${log.name} -> ${path.basename(newPath)}`);
        } catch (e) {
            console.warn(`⚠️ [DIAG] Failed to split large log ${log.name}:`, e instanceof Error ? e.message : e);
        }
    }

    /**
     * Records a technical trace point for debugging.
     */
    trace(module: string, step: number | string, message: string, data?: any) {
        const timestamp = new Date().toISOString();
        let dataStr = "";
        if (data) {
            try {
                // Safe stringify to prevent circular reference errors or extreme blocking
                const cache = new Set();
                dataStr = " | Data: " + JSON.stringify(data, (key, value) => {
                    if (typeof value === 'object' && value !== null) {
                        if (cache.has(value)) return "[Circular]";
                        cache.add(value);
                    }
                    // Limit string length in data fields
                    if (typeof value === "string" && value.length > 500) return value.substring(0, 500) + "...";
                    return value;
                });
            } catch (e) {
                dataStr = " | Data: [Serialization Error]";
            }
        }
        
        const entry = `[${timestamp}] [${module.toUpperCase()}_Trace_${step}] ${message}${dataStr}\n`;
        
        // Log to console for real-time monitoring
        console.log(`  🔍 ${entry.trim().substring(0, 200)}${entry.length > 200 ? "..." : ""}`);
        
        try {
            // Use synchronous write still to ensure trace is flushed, but wrap in try-catch to prevent crash
            fs.appendFileSync(DIAG_LOG, entry);
        } catch (e) {
            console.warn("  ⚠️ [DIAG] Trace write failed (Log file might be locked):", e instanceof Error ? e.message : e);
        }
    }

    /**
     * Specifically for logging fallbacks and retries.
     */
    reportFallback(activeModel: string, status: number | string, nextModel: string) {
        this.trace("SYSTEM", "Fallback", `Model ${activeModel} failed (${status}). Retrying with ${nextModel}.`);
    }

    /**
     * Scans the system for all running node.exe processes (Windows) asynchronously.
     */
    async getProcessAudit(): Promise<{ count: number; pids: number[]; namedPids: { pid: number; name: string }[] }> {
        return new Promise((resolve) => {
            const child = spawn("tasklist", ["/FI", "IMAGENAME eq node.exe", "/FO", "CSV", "/NH"]);
            let stdout = "";
            
            child.stdout.on("data", (data: any) => stdout += data.toString());
            child.on("close", () => {
                const lines = stdout.trim().split("\n").filter(l => l.includes("node.exe"));
                const pids = lines.map(line => {
                    const parts = line.split('","');
                    return parseInt(parts[1]);
                }).filter(pid => !isNaN(pid));
                
                const currentPid = process.pid;
                const namedPids = pids.map(pid => ({
                    pid,
                    name: pid === currentPid ? "Main Bot (Active)" : "Others (Stale/Sidecar)"
                }));
                resolve({ count: pids.length, pids, namedPids });
            });
            child.on("error", (err: any) => {
                console.warn("  ⚠️ [DIAG] Process audit failed:", err.message);
                resolve({ count: 0, pids: [], namedPids: [] });
            });
        });
    }

    /**
     * Checks if a specific PID is actually a running node process.
     */
    async isProcessRunning(pid: number): Promise<boolean> {
        const audit = await this.getProcessAudit();
        return audit.pids.includes(pid);
    }

    /**
     * Checks if a specific port is in use and returns all PIDs associated with it.
     * 🛡️ [v12.2] Hardened to find multiple owners (e.g. child processes).
     */
    async getPidsOnPort(port: number): Promise<number[]> {
        return new Promise((resolve) => {
            const cmd = `Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess`;
            const child = spawn("powershell", ["-Command", cmd]);
            let stdout = "";
            child.stdout.on("data", (data: any) => stdout += data.toString());
            child.on("close", () => {
                const pids = stdout.trim().split(/\s+/).map(p => parseInt(p)).filter(p => !isNaN(p) && p > 0);
                resolve([...new Set(pids)]); // Unique PIDs
            });
            child.on("error", () => resolve([]));
        });
    }

    /**
     * Compatibility wrapper for single PID retrieval.
     */
    async getPidOnPort(port: number): Promise<number | null> {
        const pids = await this.getPidsOnPort(port);
        return pids.length > 0 ? pids[0] : null;
    }

    /**
     * Forcefully kills a process by PID.
     * 🛡️ [v12.1] Waits for process to actually disappear.
     */
    async killProcess(pid: number): Promise<boolean> {
        if (!pid || pid === process.pid) return false;

        return new Promise((resolve) => {
            const child = spawn("taskkill", ["/F", "/T", "/PID", pid.toString()]);
            child.on("close", async (code: number | null) => {
                // Wait for up to 3 seconds for the process to truly vanish
                for (let i = 0; i < 6; i++) {
                    const running = await this.isProcessRunning(pid);
                    if (!running) return resolve(true);
                    await new Promise(r => setTimeout(r, 500));
                }
                resolve(code === 0);
            });
            child.on("error", () => resolve(false));
        });
    }


    /**
     * Returns the system boot time as a timestamp (UTC).
     * Uses PowerShell to query the OS.
     */
    async getSystemBootTime(): Promise<number> {
        return new Promise((resolve) => {
            const child = spawn("powershell", ["-Command", "[Management.ManagementDateTimeConverter]::ToDateTime((Get-CimInstance Win32_OperatingSystem).LastBootUpTime).ToString('yyyy-MM-ddTHH:mm:ssZ')"]);
            let stdout = "";
            child.stdout.on("data", (data: any) => stdout += data.toString());
            child.on("close", () => {
                const ts = new Date(stdout.trim()).getTime();
                resolve(isNaN(ts) ? 0 : ts);
            });
            child.on("error", () => resolve(0));
        });
    }

    /**
     * Global crash handler to ensure the "last words" of the process are saved.
     * 🛡️ Optimized to prevent recursive EPIPE loops (Death Loops).
     */
    handleFatalError(type: string, error: any) {
        if (this.isHandlingFatalError) return; // Anti-Recursion Guard
        this.isHandlingFatalError = true;

        const timestamp = new Date().toISOString();
        const stack = error instanceof Error ? error.stack : JSON.stringify(error);
        const entry = `\n=== FATAL ${type.toUpperCase()} [${timestamp}] ===\n${stack}\n=====================================\n`;
        
        // 🛡️ EPIPE-Safe Console Output
        try {
            process.stderr.write(`\n❌ FATAL ERROR (${type}): ${stack}\n`);
        } catch (e) {
            // Silently ignore if stderr is broken (EPIPE)
        }
        
        try {
            fs.appendFileSync(CRASH_LOG, entry);
        } catch (e) {
            // Log to console if filesystem fails, but wrap it
            try { process.stderr.write("⚠️ Could not write to crash log file.\n"); } catch (se) {}
        }
        
        // Give time for file write before exit, then kill process hard
        setTimeout(() => {
            console.log("Shutting down due to fatal error...");
            process.exit(1);
        }, 500);
    }
    /**
     * Returns a logger object compatible with GramJS.
     * 🛡️ [V6.5] Optimized to use async logging to prevent event loop lag.
     */
    getGramJSLogger(): any {
        const logToFile = (level: string, message: string) => {
            const timestamp = new Date().toISOString();
            const entry = `[${timestamp}] [GRAMJS_${level.toUpperCase()}] ${message}\n`;
            fs.appendFile(DIAG_LOG, entry, (err) => {
                if (err) console.warn("  ⚠️ [DIAG] GramJS Log append failed:", err.message);
            });
        };

        return {
            log: (level: string, message: string) => {
                logToFile(level, message);
                if (level === "error") console.error(`  ❌ [GRAMJS_ERROR] ${message}`);
            },
            debug: (message: string) => logToFile("debug", message),
            info: (message: string) => logToFile("info", message),
            warn: (message: string) => logToFile("warn", message),
            error: (message: string) => {
                logToFile("error", message);
                console.error(`  ❌ [GRAMJS_ERROR] ${message}`);
            },
            canSend: (level: string) => true,
            isLevelEnabled: (level: string) => true,
        };
    }
}

export const diagnostics = new DiagnosticsManager();
