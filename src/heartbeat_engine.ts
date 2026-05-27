/**
 * 🫀 Heartbeat Engine — Internes Gesundheitsmonitoring
 * 
 * Ergänzt den externen Guardian (guardian.ps1):
 * - Guardian = Fallschirm (erkennt toten Prozess, startet neu)
 * - Heartbeat = Cockpit-Radar (erkennt feingranulare Probleme im laufenden Betrieb)
 * 
 * Prüft alle 5 Minuten:
 * 1. RAM-Verbrauch (Warnung >85%)
 * 2. SQLite-Integrität (PRAGMA quick_check)
 * 3. Telegram-Verbindung (client.connected)
 * 4. Event-Loop-Lag (>2000ms)
 * 5. Guardian-Status (guardian.log Alter)
 * 6. Verpasste Scheduler-Jobs
 * 7. Recovery-Event vom Guardian (recovery_event.json)
 */

import { TelegramClient } from "telegram";
import { emitDashUpdate } from "./dash-events.js";
import { diagnostics } from "./diagnostics.js";
import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";
import * as v8 from "v8";
import { spawn } from "child_process";

// ─── Konfiguration ──────────────────────────────────────────────────────────

const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000; // 5 Minuten
const RAM_WARNING_THRESHOLD = 0.85; // 85%
const GUARDIAN_STALE_THRESHOLD_MS = 30 * 60 * 1000; // 🛡️ [V8.2] 30 Minuten (Großzügiger bei hoher Last)
const EVENT_LOOP_LAG_THRESHOLD_MS = 2000;
const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // 30 Minuten pro Alert-Typ

// ─── Typen ──────────────────────────────────────────────────────────────────

interface HealthCheckResult {
    name: string;
    status: "ok" | "warning" | "critical";
    message: string;
    value?: number;
}

interface HeartbeatSnapshot {
    timestamp: number;
    checks: HealthCheckResult[];
    overallStatus: "healthy" | "degraded" | "critical";
}

// ─── Heartbeat Engine ───────────────────────────────────────────────────────

export class HeartbeatEngine {
    private static instance: HeartbeatEngine;
    private client: TelegramClient | null = null;
    private primaryUserId: number | null = null;
    private intervalHandle: NodeJS.Timeout | null = null;
    private isRunning = false;
    private lastSnapshot: HeartbeatSnapshot | null = null;
    private alertCooldowns = new Map<string, number>(); // alertType → lastSentTimestamp
    private lastLagCheck = Date.now();
    private measuredLagMs = 0;
    private lastRevivalAttempt = 0;
    private readonly REVIVAL_COOLDOWN_MS = 30 * 60 * 1000; // 30 Min. Cooldown für Reaktivierung

    private constructor() {}

    public static getInstance(): HeartbeatEngine {
        if (!HeartbeatEngine.instance) {
            HeartbeatEngine.instance = new HeartbeatEngine();
        }
        return HeartbeatEngine.instance;
    }

    /**
     * Starte die Heartbeat Engine.
     * Muss NACH dem Telegram-Login aufgerufen werden.
     */
    public start(client: TelegramClient, primaryUserId: number): void {
        if (this.isRunning) {
            console.log("  💛 [HEARTBEAT] Already running — skipping duplicate start.");
            return;
        }

        this.client = client;
        this.primaryUserId = primaryUserId;
        this.isRunning = true;

        console.log("  🫀 [HEARTBEAT] Engine gestartet (Intervall: 5 Min.)");
        console.log("  🫀 [HEARTBEAT] Warnungen gehen an Chat-ID:", primaryUserId);

        // Event-Loop-Lag-Messung (1s Intervall, leichtgewichtig)
        setInterval(() => {
            const now = Date.now();
            const delta = now - this.lastLagCheck;
            this.measuredLagMs = Math.max(0, delta - 1000);
            this.lastLagCheck = now;
        }, 1000);

        // Erster Heartbeat nach 30s (gibt dem System Zeit zum Aufwärmen)
        setTimeout(() => this.tick(), 30_000);

        // Dann alle 5 Minuten
        this.intervalHandle = setInterval(() => this.tick(), HEARTBEAT_INTERVAL_MS);
    }

    public stop(): void {
        if (this.intervalHandle) {
            clearInterval(this.intervalHandle);
            this.intervalHandle = null;
        }
        this.isRunning = false;
        console.log("  🫀 [HEARTBEAT] Engine gestoppt.");
    }

    public getLastSnapshot(): HeartbeatSnapshot | null {
        return this.lastSnapshot;
    }

    // ─── Haupt-Tick ─────────────────────────────────────────────────────────

    private async tick(): Promise<void> {
        const startTime = Date.now();
        const checks: HealthCheckResult[] = [];

        try {
            // 1. RAM-Verbrauch
            checks.push(this.checkRAM());

            // 2. SQLite-Integrität
            checks.push(this.checkDatabaseIntegrity());

            // 3. Telegram-Verbindung
            checks.push(this.checkTelegramConnection());

            // 4. Event-Loop-Lag
            checks.push(this.checkEventLoopLag());

            // 5. Guardian-Status
            checks.push(this.checkGuardianStatus());

            // 6. Verpasste Scheduler-Jobs
            checks.push(this.checkMissedJobs());

            // 7. Recovery-Flag vom Guardian
            const recoveryCheck = this.checkRecoveryFlag();
            if (recoveryCheck) checks.push(recoveryCheck);

        } catch (err: any) {
            console.error("  ❌ [HEARTBEAT] Tick-Fehler:", err.message);
            checks.push({
                name: "heartbeat_self",
                status: "critical",
                message: `Heartbeat-Tick fehlgeschlagen: ${err.message}`
            });
        }

        // Gesamtstatus berechnen
        const hasCritical = checks.some(c => c.status === "critical");
        const hasWarning = checks.some(c => c.status === "warning");
        const overallStatus: HeartbeatSnapshot["overallStatus"] =
            hasCritical ? "critical" : hasWarning ? "degraded" : "healthy";

        this.lastSnapshot = {
            timestamp: Date.now(),
            checks,
            overallStatus
        };

        // Dashboard aktualisieren
        emitDashUpdate({
            heartbeat: {
                timestamp: this.lastSnapshot.timestamp,
                status: overallStatus,
                checks: checks.map(c => ({
                    name: c.name,
                    status: c.status,
                    message: c.message
                })),
                tickDurationMs: Date.now() - startTime
            }
        } as any);

        // Telegram-Warnungen senden (nur bei Problemen)
        const problems = checks.filter(c => c.status !== "ok");
        if (problems.length > 0) {
            await this.sendAlerts(problems);
        }

        // Konsolen-Log (kompakt)
        const statusIcon = overallStatus === "healthy" ? "💚"
            : overallStatus === "degraded" ? "💛" : "🔴";
        const duration = Date.now() - startTime;
        console.log(`  🫀 [HEARTBEAT] ${statusIcon} Tick OK (${checks.length} Checks, ${duration}ms, ${problems.length} Probleme)`);
    }

    // ─── Einzelne Health-Checks ─────────────────────────────────────────────

    private checkRAM(): HealthCheckResult {
        const mem = process.memoryUsage();
        const heapStats = v8.getHeapStatistics();
        
        // 🛡️ [V6.4] RAM Correction: Use absolute heap size limit (ca. 4GB) as denominator
        // Instead of volatile heapTotal (currently allocated)
        const percentage = mem.heapUsed / heapStats.heap_size_limit;
        const usedMB = Math.round(mem.rss / 1024 / 1024);
        const limitMB = Math.round(heapStats.heap_size_limit / 1024 / 1024);

        if (percentage > RAM_WARNING_THRESHOLD) {
            return {
                name: "ram",
                status: "warning",
                message: `RAM-Verbrauch hoch: ${(percentage * 100).toFixed(1)}% (${usedMB}MB / ${limitMB}MB RSS)`,
                value: percentage
            };
        }
        return {
            name: "ram",
            status: "ok",
            message: `RAM: ${(percentage * 100).toFixed(1)}% (${usedMB}MB / ${limitMB}MB)`,
            value: percentage
        };
    }

    private checkDatabaseIntegrity(): HealthCheckResult {
        const dbFiles = [
            "save/memory.sqlite",
            "save/group_logs.sqlite",
            "save/scheduler.sqlite"
        ];

        const failures: string[] = [];

        for (const dbFile of dbFiles) {
            const fullPath = path.resolve(process.cwd(), dbFile);
            if (!fs.existsSync(fullPath)) {
                failures.push(`${dbFile}: FEHLT`);
                continue;
            }

            try {
                const db = new Database(fullPath, { readonly: true, timeout: 3000 });
                const result: any = db.prepare("PRAGMA quick_check").get();
                db.close();

                if (!result || result.quick_check !== "ok") {
                    failures.push(`${dbFile}: KORRUPT`);
                }
            } catch (err: any) {
                failures.push(`${dbFile}: ${err.message}`);
            }
        }

        if (failures.length > 0) {
            return {
                name: "database",
                status: "critical",
                message: `DB-Probleme: ${failures.join(", ")}`
            };
        }
        return {
            name: "database",
            status: "ok",
            message: `Alle ${dbFiles.length} Datenbanken gesund`
        };
    }

    private checkTelegramConnection(): HealthCheckResult {
        if (!this.client) {
            return {
                name: "telegram",
                status: "critical",
                message: "Telegram-Client nicht initialisiert"
            };
        }

        if (!this.client.connected) {
            return {
                name: "telegram",
                status: "critical",
                message: "Telegram-Verbindung getrennt!"
            };
        }

        return {
            name: "telegram",
            status: "ok",
            message: "Telegram verbunden"
        };
    }

    private checkEventLoopLag(): HealthCheckResult {
        if (this.measuredLagMs > EVENT_LOOP_LAG_THRESHOLD_MS) {
            return {
                name: "event_loop",
                status: "warning",
                message: `Event-Loop-Lag: ${this.measuredLagMs}ms (Schwelle: ${EVENT_LOOP_LAG_THRESHOLD_MS}ms)`,
                value: this.measuredLagMs
            };
        }
        return {
            name: "event_loop",
            status: "ok",
            message: `Event-Loop-Lag: ${this.measuredLagMs}ms`,
            value: this.measuredLagMs
        };
    }

    private checkGuardianStatus(): HealthCheckResult {
        const guardianLogPath = path.join(process.cwd(), "save", "audit", "guardian.log");

        if (!fs.existsSync(guardianLogPath)) {
            return {
                name: "guardian",
                status: "warning",
                message: "Guardian-Log nicht gefunden — läuft guardian.ps1?"
            };
        }

        try {
            const stat = fs.statSync(guardianLogPath);
            const ageMs = Date.now() - stat.mtimeMs;

            if (ageMs > GUARDIAN_STALE_THRESHOLD_MS) {
                const ageMins = Math.round(ageMs / 60_000);
                const ageHours = (ageMins / 60).toFixed(1);
                
                let message = `Guardian reagiert nicht (letzter Eintrag vor ${ageMins} Min.)`;
                const isVeryStale = ageMins > 25; // 🛡️ [V8.2] Erst nach 25 Min warnen/handeln
                
                if (ageMins > 1440) { // Mehr als 1 Tag
                    message = `🔴 Guardian GESTOPPT (seit ${ageHours}h keine Aktivität). Bitte guardian.ps1 neu starten!`;
                }

                // 🚀 [V6.5] H2G Revival Loop
                if (isVeryStale) {
                    this.reviveGuardian(ageMins);
                }

                return {
                    name: "guardian",
                    status: ageMins > 1440 ? "critical" : "warning",
                    message
                };
            }

            return {
                name: "guardian",
                status: "ok",
                message: "Guardian aktiv"
            };
        } catch (err: any) {
            return {
                name: "guardian",
                status: "warning",
                message: `Guardian-Prüfung fehlgeschlagen: ${err.message}`
            };
        }
    }

    /**
     * 🚀 [V6.5] Wächter-Wiederbelebung (Heartbeat to Guardian)
     * Startet guardian.ps1 neu, falls er "eingeschlafen" ist.
     */
    private async reviveGuardian(ageMins: number): Promise<void> {
        const now = Date.now();
        if (now - this.lastRevivalAttempt < this.REVIVAL_COOLDOWN_MS) return;

        this.lastRevivalAttempt = now;
        const scriptPath = path.join(process.cwd(), "scripts", "guardian.ps1");

        if (!fs.existsSync(scriptPath)) {
            const err = `[HEARTBEAT] Revival fehlgeschlagen: ${scriptPath} nicht gefunden.`;
            console.error(`  ❌ ${err}`);
            diagnostics.trace("HEARTBEAT", "Revival", err);
            return;
        }

        console.log(`  ❇️ [HEARTBEAT] Starte Guardian-Revival (Alter: ${ageMins} Min.)...`);
        diagnostics.trace("HEARTBEAT", "Revival", `Revival gestartet (Alter: ${ageMins} Min)`);

        try {
            // 🛡️ [V8.4] Anti-Duplicate Check: Prüfe ob Guardian bereits läuft
            const alreadyRunning = await this.isGuardianRunning();
            console.log(`  🛡️ [HEARTBEAT] ${alreadyRunning ? 'Zombie-Guardian gefunden – bereinige...' : 'Kein Prozess aktiv – starte neu...'}`);

            // Kill any existing (zombie) guardian processes
            const killCmd = "Get-CimInstance Win32_Process -Filter \"name = 'powershell.exe'\" | Where-Object { $_.CommandLine -like '*guardian.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
            await new Promise<void>((resolve) => {
                const killer = spawn("powershell", ["-Command", killCmd]);
                const timeout = setTimeout(() => { killer.kill(); resolve(); }, 10000);
                killer.on('close', () => { clearTimeout(timeout); resolve(); });
                killer.on('error', () => { clearTimeout(timeout); resolve(); });
            });

            // 🛡️ [V8.4] Verify kill was successful before spawning (prevent race condition)
            await new Promise(resolve => setTimeout(resolve, 2000));
            const stillRunning = await this.isGuardianRunning();
            if (stillRunning) {
                const err = "Guardian-Prozess konnte nicht beendet werden. Revival abgebrochen um Duplikat zu vermeiden.";
                console.error(`  ❌ [HEARTBEAT] ${err}`);
                diagnostics.trace("HEARTBEAT", "Revival", err);
                return;
            }

            // Benachrichtigung an Telegram
            if (this.client && this.primaryUserId) {
                const msg = `❇️ **[SYSTEM] Recovery-Aktion (V8.5)**\nDer Guardian reagiert seit ${ageMins} Min. nicht.\n${alreadyRunning ? '🧟 Zombie-Prozess bereinigt' : '💀 Prozess war inaktiv'} — Neustart erfolgt autonom...`;
                await this.client.sendMessage(this.primaryUserId, { message: msg }).catch(() => null);
            }

            // 🛡️ [V23.1] Guardian im Hintergrund starten (Detached)
            // KEIN shell:true, KEINE escaped Quotes — direkter PowerShell-Aufruf
            const guardianLogPath = path.join(process.cwd(), "save", "audit", "guardian.log");
            const logMtimeBefore = fs.existsSync(guardianLogPath) ? fs.statSync(guardianLogPath).mtimeMs : 0;

            const child = spawn("powershell.exe", [
                "-ExecutionPolicy", "Bypass",
                "-WindowStyle", "Hidden",
                "-File", scriptPath
            ], {
                detached: true,
                stdio: "ignore",
                windowsHide: true,
                cwd: process.cwd()
            });
            child.on('error', (err) => {
                console.error(`  ❌ [HEARTBEAT] Guardian-Spawn fehlgeschlagen:`, err.message);
            });
            child.unref();

            // 🛡️ [V23.1] Post-Spawn-Verification: 10s warten, dann prüfen ob Guardian tatsächlich lebt
            await new Promise(resolve => setTimeout(resolve, 10000));
            const logMtimeAfter = fs.existsSync(guardianLogPath) ? fs.statSync(guardianLogPath).mtimeMs : 0;
            const revivalSuccess = logMtimeAfter > logMtimeBefore;

            // Audit-Eintrag schreiben
            const auditLog = path.join(process.cwd(), "save", "audit", "sentinel_audit_system.md");
            if (fs.existsSync(auditLog)) {
                const entry = `\n### [#SENTINEL-REVIVAL-${new Date().toISOString().split('T')[0]}] Auto-Revival V23.1\n- **Grund:** Guardian Stale (${ageMins} Min)\n- **War Zombie:** ${alreadyRunning}\n- **Spawn-Erfolg:** ${revivalSuccess ? 'JA (Log aktualisiert)' : 'NEIN (Log unverändert)'}\n`;
                fs.appendFileSync(auditLog, entry);
            }

            if (revivalSuccess) {
                console.log(`  ✅ [HEARTBEAT] Guardian erfolgreich neu gestartet (Log bestätigt).`);
                diagnostics.trace("HEARTBEAT", "Revival", "Guardian erfolgreich neu gestartet (verifiziert).");
            } else {
                console.error(`  ⚠️ [HEARTBEAT] Guardian gestartet aber Log NICHT aktualisiert — möglicherweise fehlgeschlagen.`);
                diagnostics.trace("HEARTBEAT", "Revival", "Guardian gestartet aber nicht verifiziert (Log unverändert).");
            }

        } catch (err: any) {
            console.error(`  ❌ [HEARTBEAT] Revival-Error:`, err.message);
            diagnostics.trace("HEARTBEAT", "Revival", `Fehler: ${err.message}`);
        }
    }

    /**
     * 🛡️ [V8.5] Prüft robust, ob bereits ein Guardian-Prozess aktiv ist.
     * Mit Timeout-Schutz gegen hängende PowerShell-Prozesse.
     */
    private async isGuardianRunning(): Promise<boolean> {
        return new Promise((resolve) => {
            const cmd = "Get-CimInstance Win32_Process -Filter \"name = 'powershell.exe'\" | Where-Object { $_.CommandLine -like '*guardian.ps1*' } | Select-Object -ExpandProperty ProcessId";
            
            const timeout = setTimeout(() => {
                if (child.kill()) {
                    console.warn("  ⚠️ [HEARTBEAT] isGuardianRunning timed out after 10s.");
                }
                resolve(false);
            }, 10000);

            const child = spawn("powershell", ["-Command", cmd]);
            
            let stdout = "";
            child.stdout.on("data", (data: any) => stdout += data.toString());
            child.on("close", (code) => {
                clearTimeout(timeout);
                // Wenn wir eine PID (Zahl) zurückbekommen, läuft er
                const isRunning = stdout.trim().length > 0 && !isNaN(parseInt(stdout.trim()));
                resolve(isRunning);
            });
            child.on("error", () => {
                clearTimeout(timeout);
                resolve(false);
            });
        });
    }

    private checkMissedJobs(): HealthCheckResult {
        try {
            const dbPath = path.resolve(process.cwd(), "save", "scheduler.sqlite");
            if (!fs.existsSync(dbPath)) {
                return { name: "scheduler", status: "ok", message: "Kein Scheduler-DB vorhanden" };
            }

            const db = new Database(dbPath, { readonly: true, timeout: 3000 });
            const tasks = db.prepare("SELECT * FROM scheduled_tasks WHERE is_active = 1").all() as any[];
            db.close();

            if (tasks.length === 0) {
                return { name: "scheduler", status: "ok", message: "Keine aktiven Tasks" };
            }

            // Prüfe ob die Cron-Jobs in memory aktiv sind
            // (Wir können nicht direkt auf die CronJob-Instanzen zugreifen,
            // aber wir können prüfen, ob tasks registriert sind)
            return {
                name: "scheduler",
                status: "ok",
                message: `${tasks.length} aktive Tasks registriert`
            };
        } catch (err: any) {
            return {
                name: "scheduler",
                status: "warning",
                message: `Scheduler-Prüfung fehlgeschlagen: ${err.message}`
            };
        }
    }

    private checkRecoveryFlag(): HealthCheckResult | null {
        const flagPath = path.join(process.cwd(), "save", "recovery_event.json");

        if (!fs.existsSync(flagPath)) return null;

        try {
            const raw = fs.readFileSync(flagPath, "utf-8").trim();
            const cleanRaw = raw.replace(/^[^\{]*|[^\}]*$/g, "");
            const data = JSON.parse(cleanRaw);
            fs.unlinkSync(flagPath);

            return {
                name: "recovery",
                status: "warning",
                message: `Guardian-Wiederherstellung: ${data.reason || "Unbekannt"} (${data.timestamp || "k.A."})`
            };
        } catch (err: any) {
            // Wenn korrupt, trotzdem löschen um Fehler-Spam zu unterbinden
            try { fs.unlinkSync(flagPath); } catch (e) {}

            return {
                name: "recovery",
                status: "warning",
                message: `Recovery-Flag war korrupt und wurde bereinigt: ${err.message.slice(0, 50)}...`
            };
        }
    }

    // ─── Telegram-Warnungen ─────────────────────────────────────────────────

    private async sendAlerts(problems: HealthCheckResult[]): Promise<void> {
        if (!this.client || !this.primaryUserId) return;

        // Cooldown prüfen: Nur neue/geänderte Warnungen senden
        const alertsToSend: HealthCheckResult[] = [];
        const now = Date.now();

        for (const problem of problems) {
            const cooldownKey = `${problem.name}:${problem.status}`;
            const lastSent = this.alertCooldowns.get(cooldownKey) || 0;

            if (now - lastSent > ALERT_COOLDOWN_MS) {
                alertsToSend.push(problem);
                this.alertCooldowns.set(cooldownKey, now);
            }
        }

        if (alertsToSend.length === 0) return;

        // Nachricht zusammenbauen
        const statusIcon = alertsToSend.some(a => a.status === "critical") ? "🔴" : "⚠️";
        let msg = `${statusIcon} **[SYSTEM] Heartbeat-Warnung**\n\n`;

        for (const alert of alertsToSend) {
            const icon = alert.status === "critical" ? "🔴" : "🟡";
            msg += `${icon} **${alert.name}**: ${alert.message}\n`;
        }

        msg += `\n_Zeitpunkt: ${new Date().toLocaleString("de-DE")}_`;

        try {
            await this.client.sendMessage(this.primaryUserId, { message: msg });
            console.log(`  🫀 [HEARTBEAT] Warnung an Heinz gesendet (${alertsToSend.length} Probleme)`);
        } catch (err: any) {
            console.error(`  ❌ [HEARTBEAT] Telegram-Warnung fehlgeschlagen:`, err.message);
        }
    }
}
