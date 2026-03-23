import { VoIPManager } from "../voip-manager.js";
import { config } from "../config.js";
import * as fs from "fs";
import * as path from "path";

async function runHealthCheck() {
    console.log("🛡️ [HEALTH] Starting Jolie System Audit...\n");
    let errors = 0;

    // 1. Session Check
    const sessionFile = path.join(process.cwd(), "save", "session_string.txt");
    if (fs.existsSync(sessionFile)) {
        console.log("✅ [SESSION] save/session_string.txt found.");
    } else if (config.telegramSession) {
        console.log("✅ [SESSION] Config session found.");
    } else {
        console.error("❌ [SESSION] No session string found! Bot will fail login.");
        errors++;
    }

    // 2. VoIP Sidecar Check
    console.log("📡 [VOIP] Pinging Sidecar...");
    const voip = VoIPManager.getInstance();
    const isAlive = await voip.ping();
    if (isAlive) {
        console.log("✅ [VOIP] Sidecar is alive and responding.");
    } else {
        console.warn("⚠️ [VOIP] Sidecar not responding. (This is normal if not triggered yet, but verify sidecar process if call fails)");
    }

    // 3. Directory Audit
    const mandatoryDirs = ["save/audit", "save/audit/history", "logs"];
    for (const dir of mandatoryDirs) {
        if (fs.existsSync(path.join(process.cwd(), dir))) {
            console.log(`✅ [FILES] Dir /${dir} exists.`);
        } else {
            console.error(`❌ [FILES] Missing directory: /${dir}`);
            errors++;
        }
    }

    console.log(`\n🏁 [RESULT] Audit finished with ${errors} critical errors.`);
    process.exit(errors > 0 ? 1 : 0);
}

runHealthCheck().catch(err => {
    console.error("🔥 [FATAL] Health check crashed:", err);
    process.exit(1);
});
