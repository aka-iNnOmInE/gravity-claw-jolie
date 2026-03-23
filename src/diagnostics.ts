import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

const DIAG_LOG = path.join(process.cwd(), "save", "diagnostics.log");
const CRASH_LOG = path.join(process.cwd(), "save", "crash.log");

/**
 * Standardized system for technical tracing and crash reporting.
 */
class DiagnosticsManager {
    constructor() {
        // Ensure log directory exists
        const dir = path.dirname(DIAG_LOG);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        // 🛡️ Log Rotation: Archive yesterday's log if it's > 1MB
        this.rotateLogIfNeeded();
        // Check for rotation every 6 hours
        setInterval(() => this.rotateLogIfNeeded(), 6 * 60 * 60 * 1000);
    }

    private rotateLogIfNeeded() {
        try {
            if (!fs.existsSync(DIAG_LOG)) return;
            const stats = fs.statSync(DIAG_LOG);
            if (stats.size < 1 * 1024 * 1024) return; // Only rotate if > 1MB

            const dateStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
            const archiveDir = path.join(process.cwd(), "save", "logs");
            if (!fs.existsSync(archiveDir)) fs.mkdirSync(archiveDir, { recursive: true });

            const archivePath = path.join(archiveDir, `diagnostics-${dateStr}.log`);
            // Don't overwrite if already rotated today
            if (!fs.existsSync(archivePath)) {
                fs.renameSync(DIAG_LOG, archivePath);
                fs.writeFileSync(DIAG_LOG, `[${new Date().toISOString()}] [SYSTEM] Log rotated. Previous log archived to ${archivePath}\n`);
                console.log(`🔄 [DIAG] Log rotated to ${archivePath} (${(stats.size / 1024).toFixed(0)} KB)`);
            }
        } catch (e) {
            console.warn("⚠️ [DIAG] Log rotation failed:", e instanceof Error ? e.message : e);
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
     * Scans the system for all running node.exe processes (Windows).
     */
    getProcessAudit(): { count: number; pids: number[]; namedPids: { pid: number; name: string }[] } {
        try {
            const output = execSync('tasklist /FI "IMAGENAME eq node.exe" /FO CSV /NH', { encoding: "utf-8" });
            const lines = output.trim().split("\n").filter(l => l.includes("node.exe"));
            const pids = lines.map(line => {
                const parts = line.split('","');
                return parseInt(parts[1]);
            }).filter(pid => !isNaN(pid));
            
            const currentPid = process.pid;
            const namedPids = pids.map(pid => ({
                pid,
                name: pid === currentPid ? "Main Bot (Active)" : "Others (Stale/Sidecar)"
            }));

            return { count: pids.length, pids, namedPids };
        } catch (err) {
            console.warn("  ⚠️ [DIAG] Process audit failed:", err instanceof Error ? err.message : err);
            return { count: 0, pids: [], namedPids: [] };
        }
    }

    /**
     * Checks if a specific PID is actually a running node process.
     */
    isProcessRunning(pid: number): boolean {
        const audit = this.getProcessAudit();
        return audit.pids.includes(pid);
    }

    /**
     * Returns the system boot time as a timestamp (UTC).
     * Uses PowerShell to query the OS.
     */
    getSystemBootTime(): number {
        try {
            const output = execSync('powershell -Command "[Management.ManagementDateTimeConverter]::ToDateTime((Get-CimInstance Win32_OperatingSystem).LastBootUpTime).ToString(\'yyyy-MM-ddTHH:mm:ssZ\')"', { encoding: "utf-8" });
            return new Date(output.trim()).getTime();
        } catch (err) {
            console.warn("  ⚠️ [DIAG] Failed to get system boot time:", err instanceof Error ? err.message : err);
            return 0; // Fallback to 0 if fails
        }
    }

    /**
     * Global crash handler to ensure the "last words" of the process are saved.
     */
    handleFatalError(type: string, error: any) {
        const timestamp = new Date().toISOString();
        const stack = error instanceof Error ? error.stack : JSON.stringify(error);
        const entry = `\n=== FATAL ${type.toUpperCase()} [${timestamp}] ===\n${stack}\n=====================================\n`;
        
        console.error(`\n❌ FATAL ERROR (${type}):`, stack);
        fs.appendFileSync(CRASH_LOG, entry);
        
        // Give time for file write before exit
        setTimeout(() => process.exit(1), 500);
    }
    /**
     * Returns a logger object compatible with GramJS.
     */
    getGramJSLogger(): any {
        const parent = this;
        return {
            log: (level: string, message: string) => {
                // Only log to file to prevent console spam
                const timestamp = new Date().toISOString();
                fs.appendFileSync(DIAG_LOG, `[${timestamp}] [GRAMJS_${level.toUpperCase()}] ${message}\n`);
                
                // Only log errors to console
                if (level === "error") {
                    console.error(`  ❌ [GRAMJS_ERROR] ${message}`);
                }
            },
            debug: (message: string) => {
                const timestamp = new Date().toISOString();
                fs.appendFileSync(DIAG_LOG, `[${timestamp}] [GRAMJS_DEBUG] ${message}\n`);
            },
            info: (message: string) => {
                const timestamp = new Date().toISOString();
                fs.appendFileSync(DIAG_LOG, `[${timestamp}] [GRAMJS_INFO] ${message}\n`);
            },
            warn: (message: string) => {
                const timestamp = new Date().toISOString();
                fs.appendFileSync(DIAG_LOG, `[${timestamp}] [GRAMJS_WARN] ${message}\n`);
            },
            error: (message: string) => {
                const timestamp = new Date().toISOString();
                fs.appendFileSync(DIAG_LOG, `[${timestamp}] [GRAMJS_ERROR] ${message}\n`);
                console.error(`  ❌ [GRAMJS_ERROR] ${message}`);
            },
            canSend: (level: string) => true,
            isLevelEnabled: (level: string) => true,
        };
    }
}

export const diagnostics = new DiagnosticsManager();
