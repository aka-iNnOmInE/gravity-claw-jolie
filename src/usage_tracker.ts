import * as fs from "fs";
import * as path from "path";

const USAGE_FILE = path.join(process.cwd(), "save", "usage.json");

interface UsageTracker {
    lastResetMonth: number;
    tavilyCreditsUsed: number;
    googleMapsRequests: number;
}

export const TAVILY_CREDIT_LIMIT = 1000;

function loadUsage(): UsageTracker {
    const currentMonth = new Date().getMonth();
    
    try {
        if (fs.existsSync(USAGE_FILE)) {
            const dataStr = fs.readFileSync(USAGE_FILE, "utf-8");
            if (!dataStr || dataStr.trim() === "") throw new Error("Empty usage file");
            
            const data = JSON.parse(dataStr);
            
            // If we are in a new month, reset credits
            if (data.lastResetMonth !== currentMonth) {
                return {
                    lastResetMonth: currentMonth,
                    tavilyCreditsUsed: 0,
                    googleMapsRequests: 0
                };
            }
            
            return data;
        }
    } catch (error) {
        console.warn("  ⚠️ [USAGE] Failed to load usage.json, resetting to defaults:", error instanceof Error ? error.message : error);
    }
    
    return {
        lastResetMonth: currentMonth,
        tavilyCreditsUsed: 0,
        googleMapsRequests: 0
    };
}

function saveUsage(usage: UsageTracker) {
    try {
        if (!fs.existsSync(path.dirname(USAGE_FILE))) {
            fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true });
        }
        fs.writeFileSync(USAGE_FILE, JSON.stringify(usage, null, 2));
    } catch (error) {
        console.error("❌ Failed to save usage.json:", error);
    }
}

export function getTavilyUsage(): number {
    const usage = loadUsage();
    return usage.tavilyCreditsUsed;
}

export function incrementTavilyUsage(amount: number = 1) {
    const usage = loadUsage();
    usage.tavilyCreditsUsed += amount;
    saveUsage(usage);
}

export function getGoogleMapsUsage(): number {
    const usage = loadUsage();
    return usage.googleMapsRequests || 0;
}

export function incrementGoogleMapsUsage(amount: number = 1) {
    const usage = loadUsage();
    if (!usage.googleMapsRequests) usage.googleMapsRequests = 0;
    usage.googleMapsRequests += amount;
    saveUsage(usage);
}
