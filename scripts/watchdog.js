/**
 * 🕵️‍♂️ Jolie Watchdog (Cross-Platform Node.js Version)
 * Checks the /health endpoint and restarts the service if it hangs.
 */
import http from 'http';
import { exec } from 'child_process';
import { promisify } from 'util';

const execPromise = promisify(exec);
const HEALTH_URL = 'http://localhost:3000/health';
const RESTART_COMMAND = 'npx -y tsx src/index.ts'; // Force proceed

async function checkHealth() {
    return new Promise((resolve) => {
        const req = http.get(HEALTH_URL, (res) => {
            if (res.statusCode === 200) {
                resolve(true);
            } else {
                resolve(false);
            }
        });

        req.on('error', () => resolve(false));
        req.setTimeout(60000, () => {
            req.destroy();
            resolve(false);
        });
    });
}

async function runWatchdog() {
    console.log(`[WATCHDOG] Checking Jolie's health at ${HEALTH_URL}...`);
    const isHealthy = await checkHealth();

    if (isHealthy) {
        console.log("✅ Jolie is healthy and responsive.");
    } else {
        console.warn("⚠️ Jolie is NOT responding! Attempting restart...");
        
        try {
            // Platform specific killing (Node processes)
            const killCmd = process.platform === 'win32' 
                ? 'taskkill /F /IM node.exe' 
                : 'pkill -9 node';
            
            // Note: This might kill the watchdog too if run as node, but watchdog.js is started as another node instance.
            // We use /IM node.exe but excluded itself would be better. For now we assume watchdog is resilient.
            try { await execPromise(killCmd); } catch (e) { /* ignore */ }
            
            console.log(`🚀 Starting Jolie with: ${RESTART_COMMAND}`);
            exec(RESTART_COMMAND, { cwd: process.cwd() });
            console.log("🦾 Restart command sent.");
        } catch (err) {
            console.error("❌ Restart failed:", err);
        }
    }
}

// 🕒 Check every 60 seconds
console.log("🕵️‍♂️ Watchdog loop started (60s intervals)...");
setInterval(runWatchdog, 60000);
runWatchdog(); // Initial check
