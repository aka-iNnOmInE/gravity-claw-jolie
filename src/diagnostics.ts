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
    }

    /**
     * Records a technical trace point for debugging.
     */
    trace(module: string, step: number | string, message: string, data?: any) {
        const timestamp = new Date().toISOString();
        const entry = `[${timestamp}] [${module.toUpperCase()}_Trace_${step}] ${message}${data ? ' | Data: ' + JSON.stringify(data) : ''}\n`;
        
        console.log(`  🔍 ${entry.trim()}`);
        fs.appendFileSync(DIAG_LOG, entry);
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
    getProcessAudit(): { count: number; pids: number[] } {
        try {
            const output = execSync('tasklist /FI "IMAGENAME eq node.exe" /FO CSV /NH', { encoding: "utf-8" });
            const lines = output.trim().split("\n").filter(l => l.includes("node.exe"));
            const pids = lines.map(line => {
                const parts = line.split('","');
                return parseInt(parts[1]);
            }).filter(pid => !isNaN(pid));
            
            return { count: pids.length, pids };
        } catch {
            return { count: 1, pids: [process.pid] };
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
}

export const diagnostics = new DiagnosticsManager();
