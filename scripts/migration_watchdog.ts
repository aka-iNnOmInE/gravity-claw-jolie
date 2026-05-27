import Database from "better-sqlite3";
import { execSync, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";

const DB_PATH    = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\group_logs.sqlite";
const MEM_PATH   = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\memory.sqlite";
const LOG_PATH   = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\migration_health.log";
const MANIFEST_PATH = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\scripts\\channel_manifest.json";
const PID_FILE   = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\watchdog.pid";

// 🛡️ [V17.1] Tail-gap threshold: Kanal gilt nur dann als "fertig", wenn
// der letzte Fakt JÜNGER ist als die letzte Nachricht minus diesen Puffer.
const TAIL_GAP_THRESHOLD_MINUTES = 60;

// 🛡️ [V23.1] Auto-Resume: Maximal 3 Versuche, dann abandon
const MAX_AUTO_RESUME_ATTEMPTS = 3;

function log(msg: string) {
    const entry = `[${new Date().toISOString()}] [WATCHDOG] ${msg}\n`;
    fs.appendFileSync(LOG_PATH, entry);
    console.log(entry.trim());
}

// 🛡️ [V23.1] PID-Datei schreiben für externen Liveness-Check
fs.writeFileSync(PID_FILE, process.pid.toString());
log(`Watchdog V23.1 (PID-Guard Edition) started. PID ${process.pid} written to ${PID_FILE}.`);

// 🛡️ [V23.1] PID-Datei beim Beenden aufräumen
function cleanupPidFile() {
    try { if (fs.existsSync(PID_FILE)) fs.unlinkSync(PID_FILE); } catch {}
}
process.on('exit', cleanupPidFile);
process.on('SIGINT', () => { cleanupPidFile(); process.exit(0); });
process.on('SIGTERM', () => { cleanupPidFile(); process.exit(0); });

/**
 * 🛡️ [V23.1] Hilfsfunktion: Spawnt einen Prozess versteckt (kein cmd-Fenster)
 */
function spawnHidden(script: string, args: string[] = []): number | undefined {
    const child = spawn("cmd.exe", ["/c", "npx", "tsx", script, ...args], {
        cwd: "C:\\Users\\heinz\\Desktop\\Gravity Claw",
        detached: true,
        stdio: "ignore",
        shell: true,
        windowsHide: true
    });
    child.on('error', (err) => {
        log(`⚠️ Spawn-Error für ${script}: ${err.message}`);
    });
    child.unref();
    return child.pid;
}

let isRunning = false;

async function checkAndHeal() {
    if (isRunning) { log("⏭ Skipped: previous run still active."); return; }
    isRunning = true;
    try {
        const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
        const db    = new Database(DB_PATH, { readonly: true });
        const memDb = new Database(MEM_PATH, { readonly: true });
        
        let targetChannel = null;
        let isTailGap = false;
        
        // 🛡️ [V17.3] Multi-Phase Priority Check
        // Phase 1: Find ANY channel that has unprocessed threads (Basic Sync)
        for (const channel of manifest.channels) {
            const channelId = channel.id;
            
            // 🛡️ [V19.2+V23.1] ID-BASED REBUILD LOCK with RETRY-LIMITED AUTO-RESUME
            const rebuildLock = path.join(process.cwd(), "save", "audit", `rebuild_${channelId}_checkpoint.json`);
            if (fs.existsSync(rebuildLock)) {
                // [V23.0] Prüfe ob der Rebuild-Prozess tatsächlich noch läuft
                try {
                    const psOut = execSync(`powershell "(Get-CimInstance Win32_Process -Filter \\\\"Name = 'node.exe'\\\\" | Where-Object { $_.CommandLine -like '*rebuild_*' -and $_.CommandLine -like '*${channelId}*' } | Measure-Object).Count"`, { encoding: "utf8" }).trim();
                    const rebuildRunning = parseInt(psOut, 10) || 0;
                    if (rebuildRunning > 0) {
                        log(`⏭ Skipping ${channel.name}: Heavy Rebuild actively running (${rebuildRunning} process(es)).`);
                    } else {
                        // 🛡️ [V23.1] Retry-Counter prüfen
                        let checkpointData: any = {};
                        try { checkpointData = JSON.parse(fs.readFileSync(rebuildLock, "utf8")); } catch {}
                        const resumeAttempts = (checkpointData.resume_attempts || 0) + 1;

                        if (resumeAttempts > MAX_AUTO_RESUME_ATTEMPTS) {
                            // Zu oft fehlgeschlagen → abandon
                            const abandonedPath = rebuildLock.replace('.json', '.abandoned.json');
                            fs.renameSync(rebuildLock, abandonedPath);
                            log(`🔴 [ABANDONED] ${channel.name}: Auto-Resume ${MAX_AUTO_RESUME_ATTEMPTS}x fehlgeschlagen. Checkpoint umbenannt zu .abandoned.json. Manuelles Eingreifen nötig.`);
                        } else {
                            // Retry-Counter inkrementieren und zurückschreiben
                            checkpointData.resume_attempts = resumeAttempts;
                            checkpointData.last_resume_attempt = new Date().toISOString();
                            fs.writeFileSync(rebuildLock, JSON.stringify(checkpointData, null, 2));

                            log(`🔄 [AUTO-RESUME] ${channel.name}: Versuch ${resumeAttempts}/${MAX_AUTO_RESUME_ATTEMPTS}. Restarting rebuild...`);
                            const rebuildScript = `scripts/rebuild_rogereuc.ts`; // TODO: Dynamisch per Kanal
                            const pid = spawnHidden(rebuildScript);
                            log(`✅ [AUTO-RESUME] Rebuild respawned for ${channel.name} (PID: ${pid}).`);
                        }
                    }
                } catch (e: any) {
                    log(`⚠️ [AUTO-RESUME] Process check failed for ${channel.name}: ${e.message}. Skipping.`);
                }
                continue;
            }

            const audit = db.prepare(`
                SELECT 
                    COUNT(*) as total_topics,
                    SUM(CASE WHEN s.last_processed_timestamp >= t.max_ts THEN 1 ELSE 0 END) as finished_topics
                FROM (
                    SELECT IFNULL(topic_id, 'general') as tid, MAX(timestamp) as max_ts 
                    FROM group_logs 
                    WHERE chat_id = ? AND text NOT LIKE '[Media/Other]%'
                    GROUP BY tid
                ) t
                LEFT JOIN migration_state s ON s.chat_id = ? AND IFNULL(s.topic_id, 'general') = t.tid
            `).get(channelId, channelId) as any;

            const total = audit.total_topics || 0;
            const finished = audit.finished_topics || 0;

            if (total > 0 && finished < total) {
                targetChannel = channel;
                isTailGap = false;
                log(`Selected Target (BASIC SYNC): ${channel.name} (${finished}/${total} threads processed).`);
                break;
            }
        }

        // Phase 2: If all basic syncs are done, check for Tail-Gaps (Healing)
        if (!targetChannel) {
            for (const channel of manifest.channels) {
                const channelId = channel.id;

                // 🛡️ [V19.2+V23.0] ID-BASED REBUILD LOCK (same logic as Phase 1)
                const rebuildLock = path.join(process.cwd(), "save", "audit", `rebuild_${channelId}_checkpoint.json`);
                if (fs.existsSync(rebuildLock)) {
                    // Auto-Resume wird bereits in Phase 1 gehandhabt → hier nur überspringen
                    continue;
                }
                
                const lastFactRow  = memDb.prepare(
                    "SELECT MAX(created_at) as ts FROM user_facts WHERE source_chat_id = ?"
                ).get(channelId) as { ts: string | null };
                const lastMsgRow   = db.prepare(
                    "SELECT MAX(timestamp) as ts FROM group_logs WHERE chat_id = ?"
                ).get(channelId) as { ts: string | null };

                const parseAsUTC = (ts: string | null) => {
                    if (!ts) return 0;
                    const clean = ts.includes('Z') || ts.includes('+') ? ts : ts.replace(' ', 'T') + 'Z';
                    return new Date(clean).getTime();
                };

                const lastFactTime = parseAsUTC(lastFactRow?.ts);
                const lastMsgTime  = parseAsUTC(lastMsgRow?.ts);
                const gapMinutes   = (lastMsgTime - lastFactTime) / 60000;

                if (gapMinutes > TAIL_GAP_THRESHOLD_MINUTES) {
                    log(`⚠️ [TAIL-GAP] ${channel.name}: ${gapMinutes.toFixed(0)} Min neue Nachrichten ohne Fakten (Fact: ${lastFactRow?.ts}, Msg: ${lastMsgRow?.ts}). Tail-Sync wird gestartet.`);
                    targetChannel = channel;
                    isTailGap = true;
                    break;
                }
                
                log(`✅ ${channel.name} SYNCHRONIZED (gap: ${gapMinutes.toFixed(0)} min).`);
            }
        }

        if (!targetChannel) {
            log("✅ ALL CHANNELS FROM MANIFEST ARE 100% COMPLETE AND SYNCHRONIZED.");
            memDb.close();
            db.close();
            return;
        }

        // [V17.2] TAIL-GAP targets skip stall check
        if (isTailGap) {
            log(`[TAIL-GAP MODE] Skipping stall check for ${targetChannel.name}. Checking if loop is alive...`);
            try {
                const psOut = execSync('powershell "(Get-CimInstance Win32_Process -Filter \\"Name = \'node.exe\'\\" | Where-Object { $_.CommandLine -like \'*run_migration_loop*\' } | Measure-Object).Count"', { encoding: "utf8" }).trim();
                const runningCount = parseInt(psOut, 10) || 0;
                if (runningCount > 0) {
                    log(`✅ [TAIL-GAP] Migration loop is alive (${runningCount} process(es)). No action needed.`);
                } else {
                    log(`⚡ [TAIL-GAP] NO migration loop running! Spawning for ${targetChannel.name}...`);
                    const pid = spawnHidden("scripts/run_migration_loop.ts", [targetChannel.id]);
                    log(`✅ [TAIL-GAP] New migration loop spawned (PID: ${pid}).`);
                }
            } catch (e: any) {
                log(`⚠️ [TAIL-GAP] Process check failed: ${e.message}. Spawning new loop as precaution...`);
                const pid = spawnHidden("scripts/run_migration_loop.ts", [targetChannel.id]);
                log(`✅ [TAIL-GAP] Precautionary loop spawned (PID: ${pid}).`);
            }
            memDb.close();
            db.close();
            return;
        }

        const latestUpdate = db.prepare("SELECT MAX(updated_at) as last FROM migration_state WHERE chat_id = ?").get(targetChannel.id) as any;
        const now = new Date();
        const lastUpdateStr = latestUpdate && latestUpdate.last ? latestUpdate.last.replace(' ', 'T') + 'Z' : '1970-01-01T00:00:00Z';
        const lastUpdate = new Date(lastUpdateStr);
        const diffMin = (now.getTime() - lastUpdate.getTime()) / 60000;

        if (diffMin > 45) {
            log(`🚨 STALL DETECTED in ${targetChannel.name} (${diffMin.toFixed(1)}m). Initiating recovery...`);
            
            // Kill existing migration loops
            try {
                execSync('powershell "Get-CimInstance Win32_Process -Filter \\"Name = \'node.exe\' AND CommandLine LIKE \'%run_migration_loop%\'\\" | Invoke-CimMethod -MethodName Terminate"');
                log("Old processes terminated.");
            } catch (e) {
                log("No active loops found.");
            }

            // Start new loop
            log(`Restarting migration for ${targetChannel.name}...`);
            const pid = spawnHidden("scripts/run_migration_loop.ts", [targetChannel.id]);
            log(`New process spawned (PID: ${pid}).`);
        } else {
            // [V17.2] No stall, but check if any loop is actually running
            try {
                const psOut = execSync('powershell "Get-CimInstance Win32_Process -Filter \\"Name = \'node.exe\' AND CommandLine LIKE \'%run_migration_loop%\'\\" | Select-Object -ExpandProperty ProcessId"', { encoding: "utf8" }).trim();
                if (!psOut) {
                    log(`⚡ No active loop found for ${targetChannel.name} (${diffMin.toFixed(1)}m since last update). Spawning...`);
                    const pid = spawnHidden("scripts/run_migration_loop.ts", [targetChannel.id]);
                    log(`New process spawned (PID: ${pid}).`);
                }
            } catch {
                // No loop running — spawn one
                log(`⚡ No active loop found for ${targetChannel.name}. Spawning...`);
                const pid = spawnHidden("scripts/run_migration_loop.ts", [targetChannel.id]);
                log(`New process spawned (PID: ${pid}).`);
            }
        }

        memDb.close();
        db.close();
    } catch (err: any) {
        log(`❌ Error in watchdog (Sovereign Mode): ${err.message}`);
    } finally {
        isRunning = false;
    }
}

log("Monitoring based on manifest.");
setInterval(checkAndHeal, 10 * 60 * 1000);
checkAndHeal();

