/**
 * 🕵️‍♂️ Jolie Watchdog (Cross-Platform Node.js Version)
 * Checks the /health endpoint and restarts the service if it hangs.
 */
import http from 'http';
import { exec } from 'child_process';
import { promisify } from 'util';

const execPromise = promisify(exec);
const HEALTH_URL = 'http://localhost:3000/health';
const RESTART_COMMAND = 'npm run dev'; // Or 'npm start' in production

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
        req.setTimeout(5000, () => {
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
        process.exit(0);
    } else {
        console.warn("⚠️ Jolie is NOT responding! Attempting restart...");
        
        try {
            // Platform specific killing (Node processes)
            const killCmd = process.platform === 'win32' 
                ? 'taskkill /F /IM node.exe' 
                : 'pkill -9 node';
            
            try { await execPromise(killCmd); } catch (e) { /* ignore if not running */ }
            
            console.log(`🚀 Starting Jolie with: ${RESTART_COMMAND}`);
            // Start detached so watchdog can exit
            const spawnOptions = {
                detached: true,
                stdio: 'ignore',
                shell: true
            };
            
            exec(RESTART_COMMAND, { cwd: process.cwd() });
            console.log("🦾 Restart command sent.");
        } catch (err) {
            console.error("❌ Restart failed:", err);
            process.exit(1);
        }
    }
}

runWatchdog();
