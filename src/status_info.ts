import { modelsManager } from "./models_manager.js";
import { getLogSize } from "./logger.js";
import { getTavilyUsage, TAVILY_CREDIT_LIMIT } from "./usage_tracker.js";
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
    const logSize = getLogSize();
    const ttsStatus = ttsEnabled ? "Aktiviert ✅" : "Deaktiviert ❌";
    const tavilyUsage = getTavilyUsage();
    
    // Get active tasks safely
    let tasksList = "";
    try {
        const tasks = getAllTasks().filter(t => t.is_active === 1);
        if (tasks.length > 0) {
            tasksList = "\n" + tasks.map(t => `  • ${t.name} (\`${t.cron_expr}\`)`).join("\n");
        } else {
            tasksList = " keine";
        }
    } catch (e) {
        tasksList = " (Datenbank lädt...)";
    }

    const report = [
        "📊 **System Status**",
        `🤖 **Modell:** \`${preferredModel}\``,
        `⏳ **Cool-off:** ${failedCount} Modelle pausiert`,
        `🔊 **Sprachausgabe:** ${ttsStatus}`,
        `📁 **Log-Größe:** \`${logSize}\``,
        `🌐 **Tavily Credits:** \`${tavilyUsage} / ${TAVILY_CREDIT_LIMIT}\``,
        `🧠 **Gedächtnis:** user.md \`${getMemorySizes().user}\` | memory.md \`${getMemorySizes().memory}\``,
        `🗄️ **Vektor-DB:** \`${getMemoryStats().count}\` Einträge (\`${getMemoryStats().dbSize}\`)`,
        `🛡️ **Process Guard:** \`${diagnostics.getProcessAudit().count}\` Instanz(en) aktiv (PID: ${process.pid})`,
        `⏰ **Geplante Tasks:**${tasksList}`,
        "",
        "Tipp: Nutze /voice um die Sprache zu ändern.",
    ].join("\n");

    return {
        text: report,
        speech: "Hier ist dein aktueller Statusbericht. Möchtest du, dass ich ihn dir vorlese?"
    };
}
