import * as fs from "fs";
import * as path from "path";

const USAGE_FILE = path.join(process.cwd(), "save", "usage.json");

interface ModelQuota {
    bars: number;           // 0-5 bars remaining
    lastSyncTimestamp: number; // When Heinz last confirmed this value
}

interface UsageTracker {
    lastResetMonth: number;
    lastResetDay: number;
    tavilyCreditsUsed: number;
    googleMapsRequests: number;
    modelQuotas: Record<string, ModelQuota>;
}

export const AG_MODEL_REGISTRY: Record<string, { id: string; label: string; refreshMin: number; tier: 'free' | 'premium', specialty: string }> = {
    "gemini-pro-high":   { id: "google/gemini-pro-1.5:high",     label: "Gemini 3.1 Pro (High)",       refreshMin: 228, tier: "premium", specialty: "Bulk (High)" },
    "gemini-pro-low":    { id: "google/gemini-2.0-flash-001",    label: "Gemini 3.1 Pro (Low)",        refreshMin: 228, tier: "premium", specialty: "Bulk (Low)" },
    "gemini-flash":      { id: "google/gemini-2.0-flash-001:free", label: "Gemini 3 Flash",              refreshMin: 270, tier: "free",    specialty: "Free" },
    "claude-sonnet":     { id: "anthropic/claude-3.5-sonnet",    label: "Claude Sonnet 4.6 (Thinking)", refreshMin: 75,  tier: "premium", specialty: "Vision" },
    "claude-opus":       { id: "anthropic/claude-3-opus",        label: "Claude Opus 4.6 (Thinking)",   refreshMin: 75,  tier: "premium", specialty: "Brain" },
    "gpt-oss":           { id: "openai/gpt-4o",                 label: "GPT-OSS 120B (Medium)",       refreshMin: 75,  tier: "premium", specialty: "Raw" },
};

export const TAVILY_CREDIT_LIMIT = 1000;

function getDefaultQuotas(): Record<string, ModelQuota> {
    const q: Record<string, ModelQuota> = {};
    for (const key of Object.keys(AG_MODEL_REGISTRY)) {
        q[key] = { bars: 5, lastSyncTimestamp: Date.now() };
    }
    return q;
}

function loadUsage(): UsageTracker {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentDay = now.getDate();
    
    try {
        if (fs.existsSync(USAGE_FILE)) {
            const dataStr = fs.readFileSync(USAGE_FILE, "utf-8");
            if (!dataStr || dataStr.trim() === "") throw new Error("Empty usage file");
            
            const data = JSON.parse(dataStr);
            
            // Monthly Reset (Tavily/Maps)
            if (data.lastResetMonth !== currentMonth) {
                return {
                    lastResetMonth: currentMonth,
                    lastResetDay: currentDay,
                    tavilyCreditsUsed: 0,
                    googleMapsRequests: 0,
                    modelQuotas: getDefaultQuotas()
                };
            }

            // Ensure modelQuotas exists (migration from old format)
            if (!data.modelQuotas) {
                data.modelQuotas = getDefaultQuotas();
            }
            
            return data;
        }
    } catch (error) {
        console.warn("  ⚠️ [USAGE] Failed to load usage.json, resetting to defaults:", error instanceof Error ? error.message : error);
    }
    
    return {
        lastResetMonth: currentMonth,
        lastResetDay: currentDay,
        tavilyCreditsUsed: 0,
        googleMapsRequests: 0,
        modelQuotas: getDefaultQuotas()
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

// ─── Tavily & Maps (unchanged) ─────────────────────────────────────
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

// ─── Model Quota API ───────────────────────────────────────────────
export function getModelQuotas(): Record<string, ModelQuota> {
    const usage = loadUsage();
    return usage.modelQuotas || getDefaultQuotas();
}

export function setModelQuota(modelKey: string, bars: number) {
    const usage = loadUsage();
    if (!usage.modelQuotas) usage.modelQuotas = getDefaultQuotas();
    usage.modelQuotas[modelKey] = {
        bars: Math.max(0, Math.min(5, bars)),
        lastSyncTimestamp: Date.now()
    };
    saveUsage(usage);
    console.log(`  🔋 [QUOTA] ${modelKey} → ${bars} bars (synced)`);
}

export function decrementModelQuota(modelKey: string) {
    const usage = loadUsage();
    if (!usage.modelQuotas) usage.modelQuotas = getDefaultQuotas();
    const current = usage.modelQuotas[modelKey]?.bars ?? 5;
    usage.modelQuotas[modelKey] = {
        bars: Math.max(0, current - 1),
        lastSyncTimestamp: Date.now()
    };
    saveUsage(usage);
}

/** Returns true if the model is at or below the 40% safety threshold (2 bars) */
export function isQuotaCritical(modelKey: string): boolean {
    const usage = loadUsage();
    const bars = usage.modelQuotas?.[modelKey]?.bars ?? 5;
    return bars <= 2;
}

/** Generates a full advisory for the current quota landscape */
export function getQuotaAdvisory(): {
    safePremium: string[];      // Premium models with ≥3 bars
    criticalModels: string[];   // Models with ≤2 bars
    recommendation: string;     // Human-readable recommendation
    opusAvailable: boolean;     // Can we recommend Opus?
    flashBars: number;          // Flash remaining bars
} {
    const quotas = getModelQuotas();
    const safePremium: string[] = [];
    const criticalModels: string[] = [];
    let opusAvailable = false;
    let flashBars = 5;

    for (const [key, reg] of Object.entries(AG_MODEL_REGISTRY)) {
        const bars = quotas[key]?.bars ?? 5;
        if (key === "gemini-flash") { flashBars = bars; continue; }
        if (bars >= 3) safePremium.push(`${reg.label} (${bars}/5)`);
        if (bars <= 2) criticalModels.push(`${reg.label} (${bars}/5)`);
        if (key === "claude-opus" && bars >= 3) opusAvailable = true;
    }

    let recommendation = "✅ Flash ist aktiv. ";
    if (opusAvailable) {
        recommendation += `Opus steht bereit (${quotas["claude-opus"]?.bars ?? 5}/5 Balken). Für komplexe Aufgaben ein Upgrade vorschlagen.`;
    } else if (quotas["claude-opus"]?.bars <= 2) {
        recommendation += `⚠️ Opus ist im Safety-Lock (≤2 Balken). **Empfehle Gemini 3.1 Pro (Low) als Brücke (Bulk-Modus)** für komplexe Aufgaben.`;
    } else if (safePremium.length > 0) {
        recommendation += `Opus ist knapp. Alternative Premium-Modelle verfügbar: ${safePremium.join(", ")}.`;
    } else {
        recommendation += "⚠️ Alle Premium-Modelle sind im kritischen Bereich (≤2 Balken). Nur Flash verwenden!";
    }

    if (criticalModels.length > 0) {
        recommendation += ` ⛔ Safety-Lock aktiv für: ${criticalModels.join(", ")}.`;
    }

    return { safePremium, criticalModels, recommendation, opusAvailable, flashBars };
}
