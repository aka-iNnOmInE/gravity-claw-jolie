import Database from "better-sqlite3";
import { execSync, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";

const DB_PATH    = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\group_logs.sqlite";
const MEM_PATH   = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\memory.sqlite";
const LOG_PATH   = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\migration_health.log";
const MANIFEST_PATH = "C:\\Users\\heinz\\Desktop\\Gravity Claw\\scripts\\channel_manifest.json";

// 🛡️ [V17.1] Tail-gap threshold: Kanal gilt nur dann als "fertig", wenn
// der letzte Fakt JÜNGER ist als die letzte Nachricht minus diesen Puffer.
const TAIL_GAP_THRESHOLD_MINUTES = 60;

function log(msg: string) {
    const entry = `[${new Date().toISOString()}] [WATCHDOG] ${msg}\n`;
    fs.appendFileSync(LOG_PATH, entry);
    console.log(entry.trim());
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

        // 2. Check for recent activity (Stall detection)
        // [V17.2] TAIL-GAP targets skip stall check: migration_state.updated_at is not
        // written during tail-sync, so the timestamp is always stale — causing false STALLs.
        if (isTailGap) {
            log(`[TAIL-GAP MODE] Skipping stall check for ${targetChannel.name}. Loop laeuft eigenstaendig.`);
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
            const child = spawn("cmd.exe", ["/c", "npx", "tsx", "scripts/run_migration_loop.ts", targetChannel.id], {
                cwd: "C:\\Users\\heinz\\Desktop\\Gravity Claw",
                detached: true,
                stdio: "ignore",
                shell: true
            });
            child.unref();
            log(`New process spawned (PID: ${child.pid}).`);
        } else {
            // [V17.2] No stall, but check if any loop is actually running
            try {
                const psOut = execSync('powershell "Get-CimInstance Win32_Process -Filter \\"Name = \'node.exe\' AND CommandLine LIKE \'%run_migration_loop%\'\\" | Select-Object -ExpandProperty ProcessId"', { encoding: "utf8" }).trim();
                if (!psOut) {
                    log(`⚡ No active loop found for ${targetChannel.name} (${diffMin.toFixed(1)}m since last update). Spawning...`);
                    const child = spawn("cmd.exe", ["/c", "npx", "tsx", "scripts/run_migration_loop.ts", targetChannel.id], {
                        cwd: "C:\\Users\\heinz\\Desktop\\Gravity Claw",
                        detached: true,
                        stdio: "ignore",
                        shell: true
                    });
                    child.unref();
                    log(`New process spawned (PID: ${child.pid}).`);
                }
            } catch {
                // No loop running — spawn one
                log(`⚡ No active loop found for ${targetChannel.name}. Spawning...`);
                const child = spawn("cmd.exe", ["/c", "npx", "tsx", "scripts/run_migration_loop.ts", targetChannel.id], {
                    cwd: "C:\\Users\\heinz\\Desktop\\Gravity Claw",
                    detached: true,
                    stdio: "ignore",
                    shell: true
                });
                child.unref();
                log(`New process spawned (PID: ${child.pid}).`);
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

log("Watchdog V17.1 (Tail-Gap Edition) started. Monitoring based on manifest.");
setInterval(checkAndHeal, 10 * 60 * 1000);
checkAndHeal();
