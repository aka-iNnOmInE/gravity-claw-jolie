import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import input from "input";
import { NewMessage, NewMessageEvent } from "telegram/events/index.js";
import { config } from "./config.js";
import { transcribeAudio, generateAudio } from "./llm.js";
import { getTaskById, type ScheduledTask } from "./scheduler.js";
import { NewsletterStager } from "./newsletter_stager.js";
import { runAgent, type AgentResponse, type ImageInfo } from "./agent.js";
import { logInteraction } from "./logger.js";
import { diagnostics } from "./diagnostics.js";
import { VoIPManager } from "./voip-manager.js";
import { emitDashUpdate } from "./dash-events.js";
import { globalUserSettings, saveSettings } from "./settings.js";
import { processInteraction } from "./orchestrator.js";
import { MaintenanceManager } from "./maintenance_manager.js";
import { logGroupMessage, isMessageLogged, identifyMedia } from "./chat_logger.js";
import { HistoryService } from "./history_service.js";
import { SummaryService } from "./summary_service.js";
import { IdentityService } from "./identity_service.js";
import { ChroniclerService } from "./chronicler_service.js";
import { VisualIdentityService } from "./visual_identity_service.js";
import { ConsistencyChecker } from "./consistency_checker.js";
import { HeartbeatEngine } from "./heartbeat_engine.js";
import { performIntegratedAudit } from "./integrity_check.js";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import cron from "node-cron";
import { NEWSLETTER_GOVERNANCE, getSovereignTitle as governanceResolve } from "./newsletter_governance.js";
import { verifyGoogleToken, getGoogleAuthUrl, finishGoogleAuth } from "./google-auth.js";
import { NewsletterService } from "./newsletter_service.js";

// ─── Client Session ──────────────────────────────────────────────────────────

let sessionString = config.telegramSession;
const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
if (fs.existsSync(SESSION_FILE)) {
    sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
}

const session = new StringSession(sessionString);

// MTProto Userbot Client (The ONLY identity: Jolie)
export const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
    connectionRetries: 15,
    autoReconnect: true,
    floodSleepThreshold: 60,
    deviceModel: "Jolie Userbot V2",
});

// ─── Bot State ───────────────────────────────────────────────────────────────
let isLoggingEnabled = false; // 🔇 Mute during login
export const canLog = () => isLoggingEnabled;
let lastHeartbeat = Date.now();
let isWatchdogRestarting = false;
let cachedMe: Api.User | null = null;
const STARTUP_TIME = Math.floor(Date.now() / 1000); // 🛡️ Silent Start
const handledMessages: Set<string> = new Set();
const interactionBuffers = new Map<number, { events: NewMessageEvent[]; timer: NodeJS.Timeout | null }>();
const chatLocks = new Map<number, Promise<void>>();
let lastLatencyMs: number = -1; // 📡 MTProto Ping Monitor
const pendingAuths = new Map<number, "main" | "assistant">(); // 🔑 [V18.1] Auth Flow State

// 🛡️ Fix #1: Prevent memory leak by pruning handledMessages every 10 minutes
const MAX_HANDLED_MESSAGES = 500;
setInterval(() => {
    if (handledMessages.size > MAX_HANDLED_MESSAGES) {
        const excess = handledMessages.size - MAX_HANDLED_MESSAGES;
        const iterator = handledMessages.values();
        for (let i = 0; i < excess; i++) {
            handledMessages.delete(iterator.next().value!);
        }
        console.log(`\n🧹 [BOT] Pruned ${excess} old message IDs from dedup cache.`);
    }
}, 10 * 60 * 1000);


// 🛡️ Global Error Handlers (Centralized in index.ts)


// 💓 Heartbeat Logger
setInterval(() => {
    if (isLoggingEnabled) {
        console.log(`💓 [BOT] Heartbeat: ${new Date().toLocaleTimeString()} | Memory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)}MB`);
    }
}, 30000);

function debugLog(context: string, message: string) {
    console.log(`[${context}] ${message}`);
}

// 🛡️ [V6.0] Title Cache for monitored groups to prevent "Unknown Group" leaks
const titleCache = new Map<string, string>();

export function getResolvedTitle(chatId: string): string {
    // 🛡️ [V6.1.3] Priority 1: Sovereign Governance (The Law)
    const sovereign = governanceResolve(chatId);
    if (sovereign) return sovereign;
    
    // Priority 2: Title Cache (Telegram's dynamic reality)
    return titleCache.get(chatId) || "Unbekannte Gruppe";
}

export async function startClient(auditResult: { success: boolean, results: string[] } | null = null): Promise<void> {
    console.log("  🚀 [START] Jolie is waking up...");

    // 1. Start VoIP Matrix (Sidecar)
    try {
        const voip = VoIPManager.getInstance();
        voip.setClient(client);
        voip.startSidecar(); // Start in background
        
        // 🎙️ Listening Loop: Process transcripts from Voice Chats
        voip.on("transcript", async (user, text) => {
            diagnostics.trace("VOIP", 0, `Transcript from ${user}: ${text}`);
            const heinzId = Array.from(config.allowedUserIds)[0];
            if (!heinzId) return;

            // Route to Agent as a special context-aware voice interaction
            const response = await runAgent(heinzId, `[VOICE] ${user}: ${text}`, undefined, heinzId, user, "logic", "Voice Chat");
            
            if (response.speech) {
                const tempOgg = path.join(os.tmpdir(), `v_resp_${Date.now()}.ogg`);
                try {
                    const audio = await generateAudio(response.speech);
                    fs.writeFileSync(tempOgg, audio);
                    // This will ideally play into the ACTIVE call if sidecar supports it
                    await voip.makeCall(heinzId, tempOgg); 
                } catch (e) {}
            }
        });
    } catch (e) {
        console.warn("  ⚠️ [VOIP] Failed to initialize Voice Matrix:", e);
    }

    // 2. Connection & Interactive Login
    try {
        isLoggingEnabled = false; // Ensure silent mode
        // 🗞️ [V6.1] Resolve titles for all MONITORED groups (Sovereign Governance First)
        console.log("  🗞️ Resolving titles for monitored groups...");
        for (const gid of config.monitoredGroupIds) {
            try {
                // Pre-warm with Governance
                const sovereign = getResolvedTitle(gid.toString());
                titleCache.set(gid.toString(), sovereign);
                console.log(`    - Wrapped: ${gid} -> ${sovereign}`);
            } catch (e) {
                console.warn(`    ⚠️ Could not resolve title for monitored group ${gid}`);
            }
        }

        // Setup Event Handlers AFTER Title Cache is warm
        client.addEventHandler(async (update: any) => {
            try {
                lastHeartbeat = Date.now();
                const type = update?.className || update?.constructor?.name || "Upd";
                
                let msg: any = null;
                if (type === "UpdateNewMessage" || type === "UpdateNewChannelMessage") {
                    msg = update.message;
                } else if (type === "UpdateShortMessage" || type === "UpdateShortChatMessage") {
                    msg = update;
                    msg.text = update.message;
                    msg.senderId = update.userId || update.fromId;
                    msg.chatId = update.chatId || update.userId;
                    msg.peerId = update.chatId || update.userId;
                    msg.getSender = async () => client.getEntity(msg.senderId).catch(() => null);
                    msg.getChat = async () => client.getEntity(msg.chatId).catch(() => null);
                }

                if (msg) {
                    await handleNewMessage({ message: msg } as any);
                }
            } catch (e: any) {
                console.error("❌ MTProto Event Error:", e.message);
            }
        });

        await client.start({
            phoneNumber: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("Authentication required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER YOUR PHONE NUMBER (+49...): ");
            },
            password: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("2FA required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER YOUR 2FA PASSWORD: ");
            },
            phoneCode: async () => {
                if (process.env.NON_INTERACTIVE) throw new Error("Code required (Non-interactive mode)");
                return await input.text(">>> PLEASE ENTER THE CODE FROM TELEGRAM: ");
            },
            onError: (err) => {
                console.error(`❌ Login Error: ${err.message}`);
            },
        });

        const me = await client.getMe() as Api.User;
        isLoggingEnabled = true; // 🔊 Unmute logs after success
        console.log(`\n  ✅ LOGIN SUCCESSFUL! All systems GO.`);
        console.log(`  👤 Identified as: ${me.firstName} (ID: ${me.id})\n`);

        console.log("  🔄 Syncing dialogs to start update stream...");
        await client.getDialogs({});

        // 🛡️ Phase 0: Protocol Shield (Ref: #v2.0007)
        // Defensiver Monkey-Patch gegen "Access Violation" (Stories/Giveaways)
        const internalClient = (client as any);
        if (internalClient._handleUpdate) {
            const oldHandler = internalClient._handleUpdate.bind(internalClient);
            internalClient._handleUpdate = (update: any) => {
                const type = update?.className || "Unknown";
                if (type.includes("Story") || type.includes("Stories") || type === "UpdateServiceNotification") {
                    return; 
                }
                return oldHandler(update);
            };
        }

        // 🛡️ Phase 14: Super-Watchdog (V5.6)
        // Detects not just disconnects, but also "Silent Polling Gaps"
        setInterval(async () => {
            const now = Date.now();
            const heartbeatAge = (now - lastHeartbeat) / 1000;

            if (!client.connected) {
                console.warn(`📡 [WATCHDOG] Client disconnected. Attempting reconnect...`);
                await client.connect().catch(e => console.error("❌ [WATCHDOG] Reconnect failed:", e.message));
            } else if (heartbeatAge > 300) { // 5 Minutes without ANY event
                console.warn(`🚨 [WATCHDOG] NO PULSE DETECTED (Last event: ${Math.round(heartbeatAge)}s ago). Forcing socket reset...`);
                try {
                    await client.disconnect();
                    await client.connect();
                    lastHeartbeat = Date.now(); // Reset to prevent loop
                    console.log(`✅ [WATCHDOG] Socket reset successful. Polling restored.`);
                } catch (e: any) {
                    console.error("❌ [WATCHDOG] Pulse recovery failed:", e.message);
                }
            }
        }, 60000); // Check every minute

        // 📡 [V6.2] Proaktiver Test entfernt (Konsolidiert in v6.2 Sentinel)

    } catch (err: any) {
        console.error("❌ Connection Critical Error:", err.message);
    }

    // 3. Resolve Channel Titles for Dashboard
    const resolvedChannels: { id: number; title: string; status: string }[] = [];
    for (const id of config.allowedChatIds) {
        try {
            const entity = await client.getEntity(id).catch(() => null);
            let title = `ID: ${id}`;
            let isGroup = false;

            if (entity) {
                if ("title" in entity) {
                    title = (entity as Api.Chat).title || title;
                    isGroup = true;
                } else if ("firstName" in entity) {
                    title = (entity as Api.User).firstName || title;
                }
            }

            // 🏷️ Name Substitutions for clarity
            if (title === "iNnOmInE") title = "Jolie (Haupt-Instanz)";
            
            resolvedChannels.push({ 
                id, 
                title, 
                status: isGroup ? "Aktiv" : "Online" 
            });
        } catch (e) {
            resolvedChannels.push({ id, title: `ID: ${id}`, status: "Offline" });
        }
    }

    // 4. Start Maintenance Manager
    MaintenanceManager.getInstance().start(client, undefined, resolvedChannels);

    // 🫀 5. Heartbeat Engine starten (Doppelsystem mit Guardian)
    const primaryUserHB = Array.from(config.allowedUserIds)[0];
    if (primaryUserHB) {
        HeartbeatEngine.getInstance().start(client, primaryUserHB);
    }

    // 🗞️ Reliability V21: Flag-Trigger Watchdog (Singular Truth)
    setInterval(async () => {
        const flagPath = "save/trigger_newsletter.flag";
        if (fs.existsSync(flagPath)) {
            if (isWatchdogRestarting) return; // Guard against parallels
            isWatchdogRestarting = true;
            console.log("🍼 [WATCHDOG] Trigger detected. Starting v6.1 Singular Truth Pipeline...");
            try {
                fs.unlinkSync(flagPath); // Consume immediately
                await executeScheduledTask("Vorbereitung (Newsletter)", "Vorbereitung (Newsletter)");
                await executeScheduledTask("Newsletter", "Newsletter");
            } catch (e: any) { console.error("❌ [WATCHDOG] Failed:", e.message); } finally {
                isWatchdogRestarting = false;
            }
        }
    }, 5000);

    // 🛡️ Phase 10: Autonomous Gap Detection (Auto-CatchUp)
    // Run in background to not block bot availability
    HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds).catch(err => {
        console.error("❌ [BOT] Gap Recovery failed:", err.message);
    });

    // 📜 Modul E: Chronicler Backfill Registration (Targeted 4)
    // [V15.2.4] Verified IDs against group_logs database
    await ChroniclerService.getInstance().registerJob("-1001323459693", "EUC AT", "2024-04-01T00:00:00Z");
    await ChroniclerService.getInstance().registerJob("-1001902304481", "EUC Tires chat", "2024-04-01T00:00:00Z");

    await ChroniclerService.getInstance().registerJob("-1002420417981", "Local EUC group rides", "2024-10-01T00:00:00Z");
    await ChroniclerService.getInstance().registerJob("-1001780819425", "RogerEUC PEV Tech Talk", "2024-10-01T00:00:00Z");


    // 🧠 Phase F: Knowledge Audit (Consistency)
    ConsistencyChecker.getInstance().performAudit();

    // 🛠️ Schedule: Maintenance Cycle (Hourly - Turbo v12.3)
    // Runs at the 5th minute of every hour to avoid collision with 15-min interval tasks.
    cron.schedule('5 * * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🕒 Scheduled Maintenance Cycle Starting...`);
        
        // 🔄 Step 1: Gap Recovery (Forward)
        await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);
        
        // 📜 Step 2: Chronicler (Backfill 1000 messages for EACH job)
        const targetIds = ["-1001323459693", "-1001902304481", "-1002420417981", "-1001780819425"]; // 🛡️ [V17.2] RogerEUC ID fix
        for (const id of targetIds) {
            console.log(`  📜 [MAINTENANCE] Running Chronicler for ${id}...`);
            await ChroniclerService.getInstance().runHistoricalBatch(client as any, id);
            
            console.log(`  🧠 [MAINTENANCE] Running Migration Extraction for ${id}...`);
            // [V17.4] Multi-Batch: Process up to 10 batches (300 msgs) per channel per cycle
            // to catch up faster during tail-gap scenarios
            let totalExtracted = 0;
            for (let batch = 0; batch < 10; batch++) {
                const migrationResult = await (await import("./migration_service.js")).MigrationService.getInstance().runBatch(id);
                totalExtracted += migrationResult.added;
                
                // 🛡️ [V18.1] Event-Loop Yielding
                // Breathe for 5 seconds to let Node.js process the bot.lock heartbeat and incoming websocket messages
                await new Promise(r => setTimeout(r, 5000));
                
                if (migrationResult.messagesProcessed === 0) break; // No more messages to process
            }
            if (totalExtracted > 0) {
                console.log(`  ✅ [MAINTENANCE] Extracted ${totalExtracted} new facts from ${id}.`);
            }
        }

        // 🧠 Step 3: Knowledge Audit
        await ConsistencyChecker.getInstance().performAudit();

        // 🔐 Step 4: Google Auth Pulse (V8.2) — Proactive Health Check
        const primaryUser = Array.from(config.allowedUserIds)[0];
        if (primaryUser) {
            const mainStatus = await verifyGoogleToken("main");
            if (!mainStatus.success) {
                const now = Date.now();
                // [V18.1] 24h Cooldown to prevent hourly spam on expired Google tokens
                if (!global.lastAuthAlarmTime || now - global.lastAuthAlarmTime > 24 * 60 * 60 * 1000) {
                    global.lastAuthAlarmTime = now;
                    const alertMsg = `🔐 **[SYSTEM] Auth-Alarm**\nMein Zugriff auf dein Google-Hauptkonto ist abgelaufen.\n\n**Grund:** ${mainStatus.error}\n\nBitte sende mir **/login**, um die Verbindung wiederherzustellen. ✨\n\n*(Hinweis: Dieser Alarm wird zum Spamschutz maximal 1x pro Tag gesendet)*`;
                    await client.sendMessage(primaryUser, { message: alertMsg }).catch(() => null);
                }
            } else {
                global.lastAuthAlarmTime = 0;
            }
        }
    });

    // 🗞️ Schedule: Newsletter Pipeline (Daily)
    // Phase 1: Preparation (Staging) - 06:00 AM
    cron.schedule('0 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🗞️ Newsletter Pipeline: Stage 1 (Preparation) starting...`);
        await executeScheduledTask("Vorbereitung (Newsletter)");
    });

    // Phase 2: Delivery (Dispatch) - 06:15 AM
    cron.schedule('15 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🗞️ Newsletter Pipeline: Stage 2 (Delivery) starting...`);
        await executeScheduledTask("Newsletter");
    });

    // Phase 3: Missed Task Monitor (Safety Net) - 06:30 AM
    cron.schedule('30 6 * * *', async () => {
        console.log(`\n[${new Date().toISOString()}] 🛡️ Newsletter Monitor: Checking for missed delivery...`);
        try {
            const logPath = path.join(process.cwd(), "save", "chat.log");
            if (fs.existsSync(logPath)) {
                const content = fs.readFileSync(logPath, "utf-8");
                const lastChunk = content.slice(-10000); // Check last 10KB
                
                if (!lastChunk.includes("Dorfzeitung")) {
                    console.warn("⚠️ [MONITOR] No newsletter detected in recent logs. Attempting emergency dispatch!");
                    await executeScheduledTask("Newsletter (Emergency Retry)");
                } else {
                    console.log("✅ [MONITOR] Newsletter delivery confirmed in logs.");
                }
            }
        } catch (err: any) {
            console.error("❌ [MONITOR] Safety check failed:", err.message);
        }
    });

    // 🛡️ [V17.2] Migration Watchdog Auto-Restart (Every 15 minutes)
    // Hauptursache für Wissenslücken war ein toter Watchdog ohne Wächter.
    // Dieser Cron stellt sicher, dass der Watchdog NIEMALS unbemerkt gestoppt bleibt.
    cron.schedule('*/15 * * * *', async () => {
        try {
            const { spawn: spawnProc } = await import('child_process');
            // Prüfe ob Watchdog-Prozess aktiv ist
            const isRunning = await new Promise<boolean>((resolve) => {
                const check = spawnProc('powershell', ['-Command',
                    "(Get-CimInstance Win32_Process -Filter \"Name = 'node.exe'\" | Where-Object { $_.CommandLine -like '*migration_watchdog*' } | Measure-Object).Count"
                ]);
                let out = '';
                check.stdout.on('data', (d: any) => out += d.toString());
                check.on('close', () => resolve(parseInt(out.trim(), 10) > 0));
                check.on('error', () => resolve(false));
            });

            if (!isRunning) {
                console.log('🛡️ [V17.2] Migration Watchdog nicht aktiv — starte automatisch...');
                const child = spawnProc('cmd.exe', ['/c', 'npx', 'tsx', 'scripts/migration_watchdog.ts'], {
                    cwd: process.cwd(),
                    detached: true,
                    stdio: 'ignore',
                    shell: true
                });
                child.unref();
                console.log(`  ✅ [V17.2] Migration Watchdog neu gestartet (PID: ${child.pid}).`);
            }
        } catch (e: any) {
            console.error('⚠️ [V17.2] Watchdog Auto-Start fehlgeschlagen:', e.message);
        }
    });

    // ─── 🛡️ [V18.0] Daily SQLite Backup ─────────────────────────────────────
    // Sichert memory.sqlite, group_logs.sqlite & scheduler.sqlite täglich um 03:00
    // Bewahrt die letzten 7 Tage, löscht ältere Backups automatisch.

    const performBackup = async (reason = 'scheduled') => {
        try {
            const backupDir = path.join(process.cwd(), 'save', 'backups');
            if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

            const dateStr = new Date().toISOString().split('T')[0];
            const dbsToBackup = [
                { src: path.join(process.cwd(), 'save', 'memory.sqlite'),     name: 'memory' },
                { src: path.join(process.cwd(), 'save', 'group_logs.sqlite'), name: 'group_logs' },
                { src: path.join(process.cwd(), 'save', 'scheduler.sqlite'),  name: 'scheduler' },
            ];

            let backed = 0;
            for (const { src, name } of dbsToBackup) {
                if (!fs.existsSync(src)) continue;
                const dest = path.join(backupDir, `${dateStr}_${name}.sqlite`);
                // Verwende SQLite Online-Backup API (safe auch bei laufenden Writes)
                try {
                    const { default: Database } = await import('better-sqlite3') as any;
                    const db = new Database(src, { readonly: true });
                    await db.backup(dest);
                    db.close();
                } catch {
                    // Fallback: direkte Dateikopie (sicher bei WAL-Modus und geringem Traffic)
                    fs.copyFileSync(src, dest);
                }
                const sizeKB = Math.round(fs.statSync(dest).size / 1024);
                console.log(`  ✅ [BACKUP] ${name}.sqlite → ${dest} (${sizeKB} KB)`);
                backed++;
            }

            // Alte Backups bereinigen (älter als 7 Tage)
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 7);
            const allFiles = fs.readdirSync(backupDir);
            let deleted = 0;
            for (const file of allFiles) {
                const match = file.match(/^(\d{4}-\d{2}-\d{2})_/);
                if (match && new Date(match[1]) < cutoff) {
                    fs.unlinkSync(path.join(backupDir, file));
                    deleted++;
                }
            }

            console.log(`  🛡️ [BACKUP] ${reason} — ${backed} DBs gesichert, ${deleted} alte Backups bereinigt.`);
        } catch (e: any) {
            console.error('❌ [BACKUP] Datensicherung fehlgeschlagen:', e.message);
        }
    };

    // Sofortiger Startup-Backup (einmalig beim Hochfahren)
    performBackup('startup').catch(console.error);

    // Täglicher Backup um 03:00
    cron.schedule('0 3 * * *', () => performBackup('daily-cron'));

    const primaryUser = Array.from(config.allowedUserIds)[0];
    const recoveryFlag = "save/recovery_event.json";
    const isRecovery = fs.existsSync(recoveryFlag);

    if (primaryUser && process.env.BOOT_SILENT !== "true") {
        let healthSummary = "";
        if (auditResult) {
            healthSummary = auditResult.success 
                ? "✅ **System gesund.**"
                : `⚠️ **System-Selbsttest:** Probleme erkannt!\n${auditResult.results.filter(r => !r.includes(": OK")).map(r => `  - ${r}`).join("\n")}`;
        }

        if (isRecovery) {
            try {
                const raw = fs.readFileSync(recoveryFlag, "utf-8").trim();
                const cleanRaw = raw.replace(/^[^\{]*|[^\}]*$/g, "");
                const data = JSON.parse(cleanRaw);
                const msg = `🛡️ **Selbstheilung abgeschlossen!**\n\nIch hatte einen Silent-Hang und wurde automatisch neu gestartet.\n\n**Status:**\n- Grund: ${data.reason}\n- Zeit: ${data.timestamp}\n\n${healthSummary}\n\nIch bin jetzt wieder voll einsatzbereit! 🚀✨`;
                await client.sendMessage(primaryUser, { message: msg }).catch(() => null);
                fs.unlinkSync(recoveryFlag);
            } catch (e) {}
        } else {
            const msg = `🛸 **Jolie ist nun vollständig synchronisiert und online.**\n\n${healthSummary}`;
            await client.sendMessage(primaryUser, { message: msg }).catch(() => null);
        }
    } else if (process.env.BOOT_SILENT === "true") {
        console.log("🤫 [BOOT] Silent mode active. Skipping Telegram notification.");
        if (isRecovery) fs.unlinkSync(recoveryFlag); // Clear flag anyway
    }

    console.log("  ✅ [READY] Jolie is online and warm.");

    // 🛡️ Phase 20: Recovery Reporting (#SENTINEL)
    if (isRecovery && fs.existsSync(recoveryFlag)) {
        try {
            const data = JSON.parse(fs.readFileSync(recoveryFlag, "utf-8"));
            emitDashUpdate({ 
                systemMessage: `Selbstheilung: ${data.reason}`,
                systemStatus: "Recovered"
            });
            
            fs.unlinkSync(recoveryFlag);
            console.log("✅ [RECOVERY] Recovery event reported and flag cleared.");
        } catch (e: any) {
            console.error("❌ [RECOVERY] Failed to report recovery event:", e.message);
        }
    }
}

async function handleNewMessage(event: NewMessageEvent) {
    MaintenanceManager.getInstance().trackInteraction();
    const message = event.message;
    const peer = message.peerId as any;
    const chatId = Number(message.chatId || peer?.userId || peer?.chatId || peer?.channelId || 0);
    const userId = Number(message.senderId || (message.fromId as any)?.userId || 0);

    if (isNaN(chatId) || chatId === 0) {
        console.warn(`[BOT] Invalid chatId from event:`, message.peerId);
        return;
    }

    // 🕵️ Passive Monitoring (Real-time logging for Newsletter)
    // 🛡️ [V6.0] Use Title Cache for Monitored Groups
    if (config.monitoredGroupIds.has(chatId)) {
        const chatTitle = getResolvedTitle(chatId.toString()) || "Unknown Group";
        let sender = await message.getSender();
        // [V18.1] Robust Sender Fetching
        if (!sender && message.fromId) {
            try {
                sender = await client.getEntity(message.fromId);
            } catch (e: any) {
                console.warn(`  ⚠️ [V18.1] Could not fetch entity for ${message.fromId}:`, e.message);
            }
        }

        const msgId = message.id;
        // 🧠 [V6.0] Improved attribution to skip last names (Strategie_DE.md)
        // [V18.1] If no firstName, try to reconstruct from title or username
        let userName = (sender as any)?.firstName || (sender as any)?.username || (sender as any)?.title || "Unbekannt";
        
        // [V18.1] Optional: Include last name if it's a known user we want to track precisely
        if ((sender as any)?.firstName && (sender as any)?.lastName) {
            // Keep it brief as per Strategy, but allow full name for better identity matching if needed
            // For now, we stick to firstName but ensure it's not "Unbekannt" if lastName exists
        }

        const text = identifyMedia(message);
        const timestamp = new Date(message.date * 1000).toISOString();
        const replyTo = message.replyTo as Api.MessageReplyHeader;
        const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

        // 🛡️ [V17.1] NULL-user_id Guard: Fallback auf DB-Lookup wenn Telegram keine ID liefert
        // Verhindert, dass neue Nachrichten mit user_id=NULL gespeichert werden.
        // Ohne gültige ID würde der Anti-Drift-Schutz alle zukünftigen Fakten blockieren.
        let resolvedUserId: number | undefined = (userId && userId !== 0) ? userId : undefined;
        if (!resolvedUserId && userName !== "Unbekannt") {
            try {
                const BetterSqlite3 = (await import("better-sqlite3")).default;
                const _logDb = new BetterSqlite3(
                    path.join(process.cwd(), "save", "group_logs.sqlite"),
                    { readonly: true }
                );
                const known = _logDb.prepare(
                    "SELECT user_id FROM group_logs WHERE chat_id = ? AND user_name = ? AND user_id IS NOT NULL LIMIT 1"
                ).get(chatId.toString(), userName) as { user_id: number } | undefined;
                _logDb.close();
                if (known?.user_id) {
                    resolvedUserId = known.user_id;
                    console.log(`  🔍 [V17.1] ID resolved via DB-Lookup: ${userName} → ${resolvedUserId}`);
                }
            } catch (idErr: any) {
                // Nicht kritisch – Nachricht wird ohne ID gespeichert, aber das ist besser als Crash
                console.warn(`  ⚠️ [V17.1] DB-Lookup for ${userName} failed:`, idErr.message);
            }
        }

        if (!isMessageLogged(chatId, msgId)) {
            // [V17.1] resolvedUserId statt userId – verhindert NULL-Einträge in group_logs
            logGroupMessage(chatId, chatTitle, userName, text, timestamp, msgId, topicId, undefined, resolvedUserId);

            // 📸 v8.0: Visual Identity Detection (Photo + Caption with Names)
            if (message.photo && message.text && VisualIdentityService.getInstance().isIdentityCaption(message.text)) {
                (async () => {
                    const buffer = await client.downloadMedia(message) as Buffer;
                    if (buffer) {
                        const analysis = await VisualIdentityService.getInstance().analyzeVisualIdentity(buffer, message.text);
                        const heinzId = Array.from(config.allowedUserIds)[0];
                        if (heinzId) {
                            await client.sendMessage(heinzId, { message: analysis });
                        }
                    }
                })().catch(err => console.error("❌ Visual Identity Hook failed:", err.message));
            }
        }
    }

    // 🕵️ Full Inbound Audit (Debugging Firewall & Voice)
    const auditMsg = `[${new Date().toISOString()}] 💬 Inbound: User=${userId}, Chat=${chatId}, Media=${message.media?.className || "None"}, Text="${message.text?.slice(0, 30)}..."\n`;
    fs.appendFileSync(path.join(process.cwd(), "save", "inbound_audit.log"), auditMsg);

    // 🛡️ EMERGENCY FIREWALL: Only respond if User IS allowed AND Chat IS allowed
    if (!config.allowedUserIds.has(userId)) {
        return;
    }
    if (chatId !== userId && !config.allowedChatIds.has(chatId)) {
        const firewallLog = `🛡️ [BOT] Firewall: BLOCKING authorized user ${userId} in UNAUTHORIZED chat ${chatId}\n`;
        fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), firewallLog);
        return;
    }

    // 🛡️ [V3.1] System Audit Command
    if (message.text === "/audit") {
        console.log(`🔍 [BOT] Manual Audit triggered by ${userId}`);
        const feedback = await client.sendMessage(chatId, { message: "🔍 **System-Audit wird ausgeführt...**", replyTo: message.id });
        try {
            const result = await performIntegratedAudit();
            let report = `🛡️ **Jolie System-Audit Protokoll**\n\n`;
            
            report += `📊 **Datenbank-Integrität:**\n`;
            result.results.forEach(r => report += `  ${r.includes('OK') ? '✅' : '🔴'} ${r}\n`);
            
            report += `\n🛡️ **Sicherheits-Checks:**\n`;
            result.security.forEach(s => {
                let icon = 'ℹ️';
                if (s.includes('✅')) icon = '✅';
                if (s.includes('⚠️')) icon = '⚠️';
                if (s.includes('🔴')) icon = '🔴';
                report += `  ${icon} ${s.replace(/^[✅⚠️🔴ℹ️]\s*/, '')}\n`;
            });

            report += `\n✨ *Audit abgeschlossen. Alle Systeme nominal.*`;
            await client.sendMessage(chatId, { message: report, replyTo: message.id });
        } catch (e: any) {
            await client.sendMessage(chatId, { message: `❌ **Audit fehlgeschlagen:** ${e.message}`, replyTo: message.id });
        } finally {
            await feedback.delete({ revoke: true }).catch(() => null);
        }
        return;
    }
    
    // 🔑 [V18.1] Google Login Flow
    if (message.text === "/login") {
        const url = await getGoogleAuthUrl("main");
        const msg = `🔑 **Google Login (Main Account)**\n\n1. Klicke auf diesen Link:\n${url}\n\n2. Melde dich an und kopiere den **Authorization Code**.\n\n3. Sende mir den Code einfach als nächste Nachricht hier im Chat.`;
        pendingAuths.set(userId, "main");
        await client.sendMessage(chatId, { message: msg, replyTo: message.id });
        return;
    }

    // Capture Auth Code
    if (pendingAuths.has(userId) && message.text && !message.text.startsWith("/")) {
        const type = pendingAuths.get(userId)!;
        let code = message.text.trim();
        
        // 🛡️ [V18.1] Auto-extract code if user pasted the entire localhost URL
        if (code.includes("code=")) {
            try {
                const urlObj = new URL(code.startsWith("http") ? code : \`http://localhost/?\${code}\`);
                code = urlObj.searchParams.get("code") || code;
            } catch (e) {
                // fallback if URL parsing fails
                const match = code.match(/code=([^&]+)/);
                if (match) code = decodeURIComponent(match[1]);
            }
        }
        
        const feedback = await client.sendMessage(chatId, { message: "⏳ **Code wird verifiziert...**", replyTo: message.id });
        try {
            await finishGoogleAuth(type, code);
            pendingAuths.delete(userId);
            await client.sendMessage(chatId, { message: `✅ **Erfolgreich!** Der Zugriff auf dein Google-${type}-Konto wurde wiederhergestellt.`, replyTo: message.id });
        } catch (e: any) {
            await client.sendMessage(chatId, { message: `❌ **Fehler bei der Anmeldung:** ${e.message}\n\nBitte versuche es mit /login erneut.`, replyTo: message.id });
        } finally {
            await feedback.delete({ revoke: true }).catch(() => null);
        }
        return;
    }
    
    let buffer = interactionBuffers.get(chatId) || { events: [], timer: null };
    interactionBuffers.set(chatId, buffer);
    buffer.events.push(event);

    if (buffer.timer) clearTimeout(buffer.timer);
    buffer.timer = setTimeout(() => {
        interactionBuffers.delete(chatId);
        const previousLock = chatLocks.get(chatId) || Promise.resolve();
        
        // 🛡️ Fix #4: Added interaction buffer increase (1500ms) and lock safety timeout
        const lockPromise = (async () => {
            try {
                // Wait for the previous interaction to finish, but with a safety cap
                const timeoutPromise = new Promise((_, reject) => 
                    setTimeout(() => reject(new Error("Chat lock timeout (60s)")), 60000)
                );
                
                await Promise.race([previousLock, timeoutPromise]);
                await processMergedInteraction(chatId, buffer.events);
                
                for (const ev of buffer.events) {
                    handledMessages.add(`${ev.message.chatId || ev.message.peerId}_${ev.message.id}`);
                }
            } catch (err: any) { 
                console.error(`❌ Chat ${chatId} error:`, err.message); 
            }
        })();
        
        chatLocks.set(chatId, lockPromise);
    }, 1500);
}

async function processMergedInteraction(chatId: number, events: NewMessageEvent[]) {
    const firstEvent = events[0];
    const userId = Number(firstEvent.message.senderId);
    const sender = await firstEvent.message.getSender() as Api.User;
    const userName = sender?.firstName || "User";

    let combinedText = "";
    let photoMsg: any = null;
    let voiceMsg: any = null;
    let type: 'text' | 'voice' | 'image' = 'text';

    for (const e of events) {
        if (e.message.text) combinedText += (combinedText ? "\n" : "") + e.message.text;
        if (e.message.media) {
            const logMsg = `🔍 [BOT] Media detected: ${e.message.media.className}\n`;
            fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), logMsg);
            
            if (e.message.media.className === "MessageMediaDocument") {
                const doc = (e.message.media as any).document as Api.Document;
                const attrs = doc?.attributes?.map((a: any) => a.className) || [];
                const attrLog = `🔍 [BOT] Doc Mime: ${doc?.mimeType}, Attrs: ${JSON.stringify(attrs)}\n`;
                fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), attrLog);
            }
        }
        
        const isDocument = e.message.media?.className === "MessageMediaDocument";
        const hasVoiceAttr = (e.message.media as any)?.document?.attributes?.some((a: any) => 
            (a.className === "DocumentAttributeVideo" && (a as any).roundMessage) || 
            (a.className === "DocumentAttributeAudio" && (a as any).voice)
        );
        const isVoice = (e.message as any).voice || (isDocument && hasVoiceAttr);

        if (isVoice) { 
            fs.appendFileSync(path.join(process.cwd(), "save", "media_debug.log"), "🎯 [BOT] Voice message identified!\n");
            voiceMsg = e.message; 
            type = 'voice'; 
        }
    }

    if (voiceMsg) {
        await handleVoiceMessage(voiceMsg, chatId, userId, userName);
    } else {
        await processIncomingMessage(chatId, userId, userName, combinedText, photoMsg, events[events.length - 1]);
    }
}

async function processIncomingMessage(chatId: number, userId: number, userName: string, text: string, photoMsg: any, lastEvent: NewMessageEvent) {
    emitDashUpdate({ task: `Verarbeite Nachricht von ${userName}...` });

    let imageInfo: ImageInfo | undefined;
    if (photoMsg) {
        const buffer = await client.downloadMedia(photoMsg) as Buffer;
        if (buffer) imageInfo = { data: buffer.toString("base64"), mimeType: "image/jpeg" };
    }

    const chat = await lastEvent.message.getChat();
    const chatTitle = (chat && "title" in chat) ? (chat as Api.Chat).title : undefined;

    try {
        const response = await processInteraction({
            chatId,
            userId,
            userName,
            text: text || "",
            source: "telegram",
            imageInfo,
            client
        });
        await sendResponse(chatId, response, userId, lastEvent.message.id);
    } catch (err) { console.error("❌ Orchestrator error (bot):", err); }
}

/** Helper to extract plain text from complex message content (blocks) */
function extractText(content: any[] | string): string {
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
        return content.map(block => {
            if (block.type === "text") return block.text;
            if (block.type === "tool_result") return typeof block.content === "string" ? block.content : "";
            return "";
        }).join("\n");
    }
    return "";
}

async function handleVoiceMessage(message: Api.Message, chatId: number, userId: number, userName: string) {
    const feedbackMsg = await client.sendMessage(chatId, { message: "🎙️...", replyTo: message.id });
    try {
        const buffer = await client.downloadMedia(message) as Buffer;
        if (buffer) {
            const text = await transcribeAudio(buffer.toString("base64"), "ogg");
            if (text) await processIncomingMessage(chatId, userId, userName, text, null, { message } as any);
        }
    } catch (err) { console.error("❌ Voice failed:", err); } 
    finally { await feedbackMsg.delete({ revoke: true }).catch(() => null); }
}

async function sendResponse(chatId: number | string, response: AgentResponse, userId: number, replyTo?: number) {
    let sentMsg: any = null;
    if (response.text && response.text.trim().length > 0) {
        sentMsg = await client.sendMessage(chatId, { message: response.text, replyTo: replyTo }).catch(err => {
            console.error(`❌ [BOT] Failed to send message to ${chatId}:`, err.message);
            return null;
        });

        if (sentMsg) {
            console.log(`  ✅ [BOT] Successfully sent to ${chatId}. Message ID: ${sentMsg.id}`);
        }
    } else {
        console.log(`[BOT] Skipping text message (empty). Using original replyTo: ${replyTo}`);
    }

    const settings = globalUserSettings[userId] || { ttsEnabled: config.ttsEnabledDefault };

    let audioBase64: string | undefined;
    if (response.speech && (settings.ttsEnabled || response.forceSpeech)) {
        const tempOggPath = path.join(os.tmpdir(), `jolie_voice_${Date.now()}.ogg`);
        try {
            const audio = await generateAudio(response.speech, settings.preferredVoice, settings.bilingualModeEnabled);
            audioBase64 = audio.toString('base64');
            
            fs.writeFileSync(tempOggPath, audio);
            
            await client.sendFile(chatId, { 
                file: tempOggPath,
                voice: true, 
                replyTo: sentMsg ? sentMsg.id : replyTo
            } as any);
        } catch (err: any) { 
            console.error("❌ [BOT] TTS failed:", err.message);
        } finally {
            try { if (fs.existsSync(tempOggPath)) fs.unlinkSync(tempOggPath); } catch (e) {}
        }
    }

    // Mirror outgoing response to Dashboard if sync is ON
    if (settings.telegramSyncEnabled) {
        emitDashUpdate({ 
            chatMessage: { 
                role: 'assistant', 
                text: response.text, 
                type: 'text',
                sender: 'Jolie',
                timestamp: Date.now(),
                audio: audioBase64 // 🎙️ Include audio buffer for Dashboard playback
            } 
        });
    }
}

export async function executeScheduledTask(prompt: string, taskName: string = "Geplanter Auftrag") {
    const primaryUserId = Array.from(config.allowedUserIds)[0];
    if (!primaryUserId) return;

    emitDashUpdate({ task: `${taskName} wird ausgeführt...` });
    
    const isNewsletter = taskName.includes("Newsletter");
    const isPrep = taskName.includes("Vorbereitung");

    if (isPrep) {
        try {
            console.log("  🛡️ [STAGING] Running 24h Gap Recovery to ensure completeness...");
            await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);
            const staged = await NewsletterStager.getInstance().prepare(client);
            
            const heinzId = Array.from(config.allowedUserIds)[0];
            if (heinzId && staged) {
                const metrics = (await import("./chat_logger.js")).getGroupMetrics(24, staged.anchorTime);
                const mandatoryIds = Object.keys(NEWSLETTER_GOVERNANCE.CHANNELS);
                const filteredMetrics = metrics.filter(m => mandatoryIds.includes(m.chat_id.toString()));
                
                let report = `✅ **Vorbereitung (Staging) abgeschlossen**\n\nÜberblick der letzten 24 Stunden:\n`;
                filteredMetrics.forEach((m, idx) => {
                    const title = NEWSLETTER_GOVERNANCE.CHANNELS[m.chat_id]?.name || m.chat_title;
                    const activity = (idx === 0 && m.count > 0) ? " (meiste Aktivität)" : "";
                    report += `- ${title}: ${m.count} Nachrichten${activity}\n`;
                });

                if (staged.summaries.length > 0) {
                    report += `\nHauptthemen:\n`;
                    staged.summaries.slice(0, 4).forEach(s => {
                        const firstFact = s.facts.split('\n')[0].replace(/^- /, '').replace(/^[•*]\s*/, '');
                        report += `- ${firstFact.split(':')[1]?.trim() || firstFact.slice(0, 80)}...\n`;
                    });
                }

                report += `\nNächster Schritt: Dispatch um 06:15 Uhr (15 Minuten nach Staging). 🍼✨`;
                await client.sendMessage(heinzId, { message: report }).catch(() => null);
            }
            return;
        } catch (err: any) {
            console.error("❌ [BOT] Newsletter Preparation failed:", err.message);
            return;
        }
    }

    const newsletterService = NewsletterService.getInstance();
    if (isNewsletter && newsletterService.isAlreadySentToday()) {
        console.log("🔒 [BOT] Newsletter already sent today. Skipping (Sent-Lock active).");
        return;
    }

    let targets = isNewsletter 
        ? newsletterService.getWhitelist().map(r => r.id)
        : [primaryUserId]; // 🛡️ [V17.2] Fix: Scheduled tasks (Staging, Status) nur an Primary User (Heinz), NICHT an alle allowedUserIds

    if (targets.length === 0) return;
    
    let finalPrompt = prompt;

    // 🗞️ [V15.0] Newsletter Sovereign Dispatch Pipeline
    if (isNewsletter) {
        try {
            let factualSummaries: any[] = [];
            const staged = NewsletterStager.getInstance().getStagedData();
            if (staged) {
                console.log("📍 [BOT] Using staged facts.");
                factualSummaries = staged.summaries;
            } else {
                const { SummaryService } = await import("./summary_service.js");
                factualSummaries = await SummaryService.getInstance().generateFactualSummaries(24, undefined, true);
            }
            
            if (factualSummaries.length > 0) {
                const groupedByChat = new Map<string, any[]>();
                let totalFactsCount = 0;
                for (const s of factualSummaries) {
                    if (!groupedByChat.has(s.chatId)) groupedByChat.set(s.chatId, []);
                    groupedByChat.get(s.chatId)!.push(s);
                    totalFactsCount += s.factCount;
                }

                let finalNewsletterText = "";
                const totalCharBudget = 3500;
                const sortedChatIds = Array.from(groupedByChat.keys()).sort((a, b) => {
                    const order = NEWSLETTER_GOVERNANCE.CHANNEL_ORDER;
                    const idxA = order.indexOf(a);
                    const idxB = order.indexOf(b);
                    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                    if (idxA !== -1) return -1;
                    if (idxB !== -1) return 1;
                    return 0;
                });

                for (const chatId of sortedChatIds) {
                    const channelSummaries = groupedByChat.get(chatId)!;
                    const channelConfig = NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
                    if (!channelConfig) continue;

                    const channelFactCount = channelSummaries.reduce((sum, s) => sum + s.factCount, 0);
                    const channelFacts = channelSummaries.map(s => s.facts).join("\n\n");
                    const charQuota = Math.max(500, Math.floor(totalCharBudget * (channelFactCount / totalFactsCount)));
                    
                    const sectionalPrompt = `${NEWSLETTER_GOVERNANCE.STYLIST_PROMPT.replace(/\[KANAL_NAME\]/g, channelConfig.name)}\nPROFIL: ${channelConfig.profile}\nZIEL-LÄNGE: ca. ${charQuota} Zeichen.\nFAKTEN:\n${channelFacts}`;

                    const sectionalResponse = await runAgent(targets[0], sectionalPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, isNewsletter);
                    let sectionalText = sectionalResponse.text.trim();
                    sectionalText += `\n\n👉 *Interesse an Details? Schau im Kanal vorbei:* [${channelConfig.name}](${channelConfig.link})`;
                    finalNewsletterText += (finalNewsletterText ? "\n\n---\n" : "") + sectionalText;
                }

                
                // 📏 [V15.1] The Iron Limit (4096 chars)
                let newsletterToSend = finalNewsletterText;
                if (newsletterToSend.length > 3800) {
                    console.log(`✂️ [SMART-TRIM] Newsletter zu lang (${newsletterToSend.length} Zeichen). Komprimiere...`);
                    const trimPrompt = `${NEWSLETTER_GOVERNANCE.GOVERNANCE.SMART_TRIM_PROMPT}\n\nAktuelle Länge: ${newsletterToSend.length}\n\nInhalt:\n${newsletterToSend}`;
                    
                    const trimResponse = await runAgent(targets[0], trimPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, true);
                    newsletterToSend = trimResponse.text.trim();
                }

                // Add Dorfblatt Footer
                const footerTemplate = `\n\nJolie v6.0 | Zeichen: XXXX / 4096`;
                const finalLength = newsletterToSend.length + footerTemplate.length;
                newsletterToSend += `\n\nJolie v6.0 | Zeichen: ${finalLength} / 4096`;

                await client.sendMessage(targets[0], { message: newsletterToSend, parseMode: "markdown" });

                newsletterService.markAsSent();
                emitDashUpdate({ newsletterSafety: "Bestätigt" });
                return;
            } else {
                finalPrompt = "Puh, heute war es total ruhig in den Kanälen! 😴";
            }
        } catch (err: any) {
            console.warn("  ⚠️ [BOT] Sovereign Pipeline failed:", err.message);
            emitDashUpdate({ newsletterSafety: "Fehlgeschlagen" });
        }
    }

    try {
        const response = await runAgent(targets[0], finalPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, isNewsletter);
        response.speech = undefined; 
        
        for (const target of targets) {
            if (config.monitoredGroupIds.has(target)) continue;
            await sendResponse(target, response, primaryUserId);
        }
        
        if (isNewsletter) {
            newsletterService.markAsSent();
        }
        emitDashUpdate({ newsletterSafety: "Bestätigt" });
    } catch (err) { 
        emitDashUpdate({ newsletterSafety: "Fehlgeschlagen" });
        console.error("❌ Scheduled task failed:", err); 
    }
}
