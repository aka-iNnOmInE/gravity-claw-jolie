import Database from 'better-sqlite3';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Gravity Claw Integrity & Security Audit (v2.0)
 * 
 * Erweitert um:
 * - .env Exposure Check (nicht im Git-Index)
 * - Port-Exposition (Port 3000 nur lokal)
 * - Zombie-Node-Prozesse
 * - Lock-Datei-Hygiene
 * - Speicherplatz-Prüfung
 */

interface AuditResult {
    success: boolean;
    results: string[];
    security: string[];
}

export async function performIntegratedAudit(): Promise<AuditResult> {
    const dbFiles = [
        'save/memory.sqlite',
        'save/group_logs.sqlite',
        'save/chat.sqlite'
    ];

    let overallSuccess = true;
    const results: string[] = [];
    const security: string[] = [];

    // ─── 1. SQLite Integrity (bestehend) ────────────────────────────────────

    for (const dbFile of dbFiles) {
        const fullPath = path.resolve(process.cwd(), dbFile);
        if (!fs.existsSync(fullPath)) {
            results.push(`${dbFile}: MISSING`);
            continue;
        }

        try {
            const db = new Database(fullPath, { readonly: true, timeout: 5000 });
            const check: any = db.prepare('PRAGMA integrity_check').get();
            const status = (check && check.integrity_check === 'ok') ? 'OK' : `FAIL (${JSON.stringify(check)})`;
            
            if (status !== 'OK') overallSuccess = false;
            results.push(`${dbFile}: ${status}`);
            db.close();
        } catch (err: any) {
            overallSuccess = false;
            results.push(`${dbFile}: ERROR (${err.message})`);
        }
    }

    // ─── 2. .env Exposure Check ─────────────────────────────────────────────

    try {
        const gitDir = path.join(process.cwd(), '.git');
        if (fs.existsSync(gitDir)) {
            const gitOutput = execSync('git ls-files .env', { cwd: process.cwd(), encoding: 'utf-8' }).trim();
            if (gitOutput.includes('.env')) {
                security.push('🔴 KRITISCH: .env ist im Git-Index! Sofort entfernen: git rm --cached .env');
                overallSuccess = false;
            } else {
                security.push('✅ .env nicht im Git-Index');
            }
        } else {
            security.push('ℹ️ Kein Git-Repository — .env-Check übersprungen');
        }
    } catch (err: any) {
        security.push(`⚠️ .env-Check fehlgeschlagen: ${err.message}`);
    }

    // ─── 3. Port-Exposition ─────────────────────────────────────────────────

    try {
        const netstat = execSync('netstat -an', { encoding: 'utf-8' });
        const port3000Lines = netstat.split('\n').filter(l => l.includes(':3000') && l.includes('LISTEN'));
        
        const externallyExposed = port3000Lines.some(l => 
            l.includes('0.0.0.0:3000') || l.includes('[::]:3000')
        );

        if (externallyExposed) {
            security.push('⚠️ Port 3000 ist von außen erreichbar (0.0.0.0). Firewall prüfen!');
        } else if (port3000Lines.length > 0) {
            security.push('✅ Port 3000 nur lokal gebunden');
        } else {
            security.push('ℹ️ Port 3000 nicht aktiv (Dashboard offline?)');
        }
    } catch (err: any) {
        security.push(`⚠️ Port-Check fehlgeschlagen: ${err.message}`);
    }

    // ─── 4. Zombie-Node-Prozesse ────────────────────────────────────────────

    try {
        const tasklist = execSync('tasklist /FI "IMAGENAME eq node.exe" /FO CSV /NH', { encoding: 'utf-8' });
        const nodeProcesses = tasklist.split('\n').filter(l => l.includes('node.exe'));
        
        if (nodeProcesses.length > 3) {
            security.push(`⚠️ ${nodeProcesses.length} Node-Prozesse aktiv — mögliche Zombies!`);
        } else {
            security.push(`✅ ${nodeProcesses.length} Node-Prozesse (normal)`);
        }
    } catch (err: any) {
        security.push(`⚠️ Zombie-Check fehlgeschlagen: ${err.message}`);
    }

    // ─── 5. Lock-Datei-Hygiene ──────────────────────────────────────────────

    try {
        const lockPath = path.join(process.cwd(), 'save', 'bot.lock');
        if (fs.existsSync(lockPath)) {
            const content = JSON.parse(fs.readFileSync(lockPath, 'utf-8'));
            const ageMs = Date.now() - content.heartbeat;
            const ageSec = Math.round(ageMs / 1000);

            if (ageSec > 120) {
                security.push(`⚠️ bot.lock veraltet (${ageSec}s) — möglicherweise verwaist`);
            } else {
                security.push(`✅ bot.lock aktuell (PID: ${content.pid}, Alter: ${ageSec}s)`);
            }
        } else {
            security.push('ℹ️ Kein bot.lock vorhanden (Bot nicht gestartet?)');
        }
    } catch (err: any) {
        security.push(`⚠️ Lock-Check fehlgeschlagen: ${err.message}`);
    }

    // ─── 6. Speicherplatz ───────────────────────────────────────────────────

    try {
        const wmic = execSync('wmic logicaldisk where "DeviceID=\'C:\'" get FreeSpace /VALUE', { encoding: 'utf-8' });
        const match = wmic.match(/FreeSpace=(\d+)/);
        if (match) {
            const freeBytes = parseInt(match[1]);
            const freeMB = Math.round(freeBytes / 1024 / 1024);
            const freeGB = (freeMB / 1024).toFixed(1);

            if (freeMB < 500) {
                security.push(`🔴 KRITISCH: Nur ${freeMB}MB (${freeGB}GB) frei auf C:`);
                overallSuccess = false;
            } else if (freeMB < 2000) {
                security.push(`⚠️ Wenig Speicherplatz: ${freeGB}GB frei auf C:`);
            } else {
                security.push(`✅ Speicherplatz: ${freeGB}GB frei auf C:`);
            }
        }
    } catch (err: any) {
        security.push(`⚠️ Speicherplatz-Check fehlgeschlagen: ${err.message}`);
    }

    // ─── Ergebnis speichern ─────────────────────────────────────────────────

    try {
        const scanResult = {
            timestamp: new Date().toISOString(),
            overallSuccess,
            database: results,
            security,
        };
        const scanPath = path.join(process.cwd(), 'save', 'audit', 'security_scan.json');
        fs.writeFileSync(scanPath, JSON.stringify(scanResult, null, 2));
    } catch (err: any) {
        console.warn('⚠️ Konnte Security-Scan nicht speichern:', err.message);
    }

    return { success: overallSuccess, results, security };
}

// CLI Support
if (process.argv[1]?.includes('integrity_check')) {
    performIntegratedAudit().then(res => {
        console.log(JSON.stringify(res, null, 2));
        process.exit(res.success ? 0 : 1);
    }).catch(err => {
        console.error("🔥 Audit crashed:", err);
        process.exit(1);
    });
}

