import { modelsManager } from "./models_manager.js";
import { MemoryManager } from "./memory_manager.js";
import { getLogSize } from "./logger.js";
import { getTavilyUsage, TAVILY_CREDIT_LIMIT, getGoogleMapsUsage } from "./usage_tracker.js";
import { getMemorySizes } from "./memory.js";
import { getMemoryStats } from "./vector_store.js";
import { getAllTasks } from "./scheduler.js";
import { config } from "./config.js";
import { diagnostics } from "./diagnostics.js";

/**
 * Generates a technical system status report.
 */
export async function getSystemStatusReport(ttsEnabled: boolean): Promise<{ text: string; speech: string }> {
    const preferredModel = modelsManager.getBestModel();
    const failedCount = modelsManager.getFailedModelsCount();

    // --- Time-Limited Metric Collection ---
    const withTimeout = async <T>(promise: Promise<T>, fallback: T, timeoutMs: number = 5000): Promise<T> => {
        let timeoutHandle: NodeJS.Timeout;
        const timeoutPromise = new Promise<T>((resolve) => {
            timeoutHandle = setTimeout(() => {
                console.warn(`  ⏰ [STATUS] Metric timed out after ${timeoutMs}ms.`);
                resolve(fallback);
            }, timeoutMs);
        });
        const result = await Promise.race([promise, timeoutPromise]);
        clearTimeout(timeoutHandle!);
        return result;
    };

    const collect = (fn: () => any, fallback: any) => {
        try { return fn(); } catch (e) { 
            console.warn("  ⚠️ [STATUS] Metric collection failure:", e instanceof Error ? e.message : e);
            return fallback; 
        }
    };

    const logSize = collect(() => getLogSize(), "Unbekannt");
    const ttsStatus = ttsEnabled ? "Aktiviert ✅" : "Deaktiviert ❌";
    const tavilyUsage = collect(() => getTavilyUsage(), 0);
    const mapsUsage = collect(() => getGoogleMapsUsage(), 0);
    const memory = collect(() => getMemorySizes(), { user: "??", memory: "??" });
    const vdb = collect(() => getMemoryStats(), { count: 0, dbSize: "0 B" });
    const memMgrStats = collect(() => MemoryManager.getInstance().getStats(), { activeFacts: 0, totalFacts: 0, pendingClarify: 0 });
    
    // Asynchronous / DB Metrics with absolute timeouts
    const audit = await withTimeout(diagnostics.getProcessAudit(), { count: 0, pids: [], namedPids: [] });
    
    let tasksList = " (Datenabfrage...)";
    try {
        const tasks = await withTimeout(Promise.resolve(getAllTasks()), []);
        const active = tasks.filter(t => t.is_active === 1);
        if (active.length > 0) {
            tasksList = "\n" + active.map(t => `  • ${t.name} (\`${t.cron_expr}\`)`).join("\n");
        } else {
            tasksList = " keine";
        }
    } catch (e) {
        tasksList = " (Nicht verfügbar)";
    }

    const report = [
        "📊 **System Status**",
        `🤖 **Modell:** \`${preferredModel}\``,
        `⏳ **Cool-off:** ${failedCount} Modelle pausiert`,
        `🔊 **Sprachausgabe:** ${ttsStatus}`,
        `📁 **Log-Größe:** \`${logSize}\``,
        `🌐 **Tavily Credits:** \`${tavilyUsage} / ${TAVILY_CREDIT_LIMIT}\` verbraucht`,
        `🗺️ **Maps Requests:** \`${mapsUsage}\` (monatlich)`,
        `🧠 **Gedächtnis:** user.md \`${memory.user}\` | memory.md \`${memory.memory}\``,
        `🗄️ **Vektor-DB:** \`${vdb.count}\` Einträge (\`${vdb.dbSize}\`)`,
        `🧠 **Aktiv-Memory (A+):** \`${memMgrStats.activeFacts}\` Fakten (${memMgrStats.pendingClarify} offen)`,
        `🛡️ **Process Guard:** \`${audit.count}\` aktive Instanz(en) (${audit.namedPids.map((p: any) => `${p.name} [\`${p.pid}\`]`).join(", ")})`,
        `⏰ **Geplante Tasks:**${tasksList}`,
        "",
        "Tipp: Nutze /voice um die Sprache zu ändern.",
    ].join("\n");

    return {
        text: report,
        speech: "Hier ist dein aktueller Statusbericht. Möchtest du, dass ich ihn dir kurz zusammenfassend vorlese?"
    };
}

/**
 * Generates a human-friendly spoken summary of the status.
 */
export async function getSystemStatusSummary(): Promise<string> {
    const preferredModel = modelsManager.getBestModel();
    const failedCount = modelsManager.getFailedModelsCount();

    // Re-use logic for timeouts
    const withTimeout = async <T>(promise: Promise<T>, fallback: T, timeoutMs: number = 3000): Promise<T> => {
        let timeoutHandle: NodeJS.Timeout;
        const timeoutPromise = new Promise<T>((resolve) => {
            timeoutHandle = setTimeout(() => resolve(fallback), timeoutMs);
        });
        const result = await Promise.race([promise, timeoutPromise]);
        clearTimeout(timeoutHandle!);
        return result;
    };

    const tavilyUsage = getTavilyUsage();
    const mapsUsage = getGoogleMapsUsage();
    
    const audit = await withTimeout(diagnostics.getProcessAudit(), { count: 0, pids: [], namedPids: [] });
    const processCount = audit.count;
    
    const tasks = await withTimeout(Promise.resolve(getAllTasks()), []);
    const taskCount = tasks.filter(t => t.is_active === 1).length;

    const parts = [
        `Alles klar, ich fasse für dich zusammen.`,
        `Ich arbeite aktuell mit dem Modell ${(preferredModel || "Kein Modell").split('/').pop()?.replace(/-|_/g, ' ')}.`,
        failedCount > 0 ? `Zur Zeit pausieren ${failedCount} Modelle im Cool-off.` : `Alle meine Backup-Systeme sind einsatzbereit.`,
        `Diesen Monat habe ich ${tavilyUsage} Tavily Suchanfragen und ${mapsUsage} Google Maps Abfragen für dich durchgeführt.`,
        `Sicherheit geht vor: Ich bin zur Zeit in ${processCount} Instanz${processCount === 1 ? '' : 'en'} aktiv.`,
        taskCount > 0 ? `Außerdem habe ich ${taskCount} automatisierte Tasks für dich im Planer.` : `Es sind aktuell keine automatisierten Aufgaben geplant.`
    ];

    return parts.join(" ") + " Hast du dazu noch Fragen?";
}
