import * as fs from "fs";
import * as path from "path";
import { emitDashUpdate } from "./dash-events.js";
import { diagnostics } from "./diagnostics.js";

const AUDIT_DIR = path.join(process.cwd(), "save", "audit");
const QUOTA_STATE_FILE = path.join(AUDIT_DIR, "quota_state.json");

/**
 * Reads all usage files and aggregates them by group since their last reset.
 */
export async function syncSessionUsage() {
    try {
        if (!fs.existsSync(QUOTA_STATE_FILE)) return;
        const state = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, "utf-8"));
        const files = fs.readdirSync(AUDIT_DIR).filter(f => f.includes("_usage_") && f.endsWith(".json"));

        const analytics: any = {};
        for (const groupId of Object.keys(state.groups)) {
            analytics[groupId] = { tokens: 0, cost: 0, models: [], refreshIn: "—", modelTotals: {} };
        }

        // Prepare groups based on state config
        for (const [groupId, group] of Object.entries(state.groups)) {
            const g = group as any;
            analytics[groupId].refreshIn = calculateRefreshIn(g.refresh_target);
            analytics[groupId].models = g.models;
            g.models.forEach((m: string) => {
                analytics[groupId].modelTotals[m] = { tokens: 0, cost: 0 };
            });
        }

        for (const file of files) {
            const filePath = path.join(AUDIT_DIR, file);
            const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
            const timestamp = new Date(data.timestamp).getTime();

            for (const [groupId, group] of Object.entries(state.groups)) {
                const g = group as any;
            const resetTime = new Date(g.reset_timestamp).getTime();
            const normalizedGroupModels = g.models.map((m: string) => normalizeModelName(m));

            if (normalizedGroupModels.includes(normalizeModelName(data.model)) && timestamp >= resetTime) {
                const totalTokens = (data.metrics.input_tokens_est || 0) + (data.metrics.output_tokens_est || 0);
                const totalCost = (data.metrics.cost_usd_est || 0);
                    
                    analytics[groupId].tokens += totalTokens;
                    analytics[groupId].cost += totalCost;
                    
                    if (analytics[groupId].modelTotals[data.model]) {
                        analytics[groupId].modelTotals[data.model].tokens += totalTokens;
                        analytics[groupId].modelTotals[data.model].cost += totalCost;
                    }
                }
            }
        }

        emitDashUpdate({ quotaAnalytics: analytics });
        diagnostics.trace("TOKEN_TRACKER", "Sync", "Quota Analytics synchronized.");
    } catch (err) {
        console.error("⚠️ [TOKEN_TRACKER] Failed to sync session usage:", err);
    }
}

/**
 * Sets a new relative refresh timer for a group.
 */
export function setQuotaTimer(groupId: string, durationStr: string) {
    try {
        if (!fs.existsSync(QUOTA_STATE_FILE)) return;
        const state = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, "utf-8"));
        if (!state.groups[groupId]) return;

        const [hours, minutes] = durationStr.split(":").map(Number);
        const target = new Date();
        target.setHours(target.getHours() + (hours || 0));
        target.setMinutes(target.getMinutes() + (minutes || 0));

        state.groups[groupId].refresh_target = target.toISOString();
        fs.writeFileSync(QUOTA_STATE_FILE, JSON.stringify(state, null, 2));
        syncSessionUsage();
    } catch (err) {
        console.error("⚠️ [TOKEN_TRACKER] Failed to set timer:", err);
    }
}

/**
 * Resets the visible usage for a specific group.
 */
export function resetQuotaUsage(groupId: string) {
    try {
        if (!fs.existsSync(QUOTA_STATE_FILE)) return;
        const state = JSON.parse(fs.readFileSync(QUOTA_STATE_FILE, "utf-8"));
        if (!state.groups[groupId]) return;

        state.groups[groupId].reset_timestamp = new Date().toISOString();
        fs.writeFileSync(QUOTA_STATE_FILE, JSON.stringify(state, null, 2));
        syncSessionUsage();
    } catch (err) {
        console.error("⚠️ [TOKEN_TRACKER] Failed to reset usage:", err);
    }
}

function calculateRefreshIn(targetIso: string): string {
    const target = new Date(targetIso).getTime();
    const now = new Date().getTime();
    const diff = target - now;
    if (diff <= 0) return "Ready";

    const hrs = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/**
 * Normalizes a model name by removing version numbers and common noise
 * to allow for more flexible matching across different logging versions.
 */
function normalizeModelName(name: string | undefined): string {
    if (!name) return "";
    return name
        .toLowerCase()
        .replace(/3\.5/g, "")
        .replace(/4\.6/g, "")
        .replace(/3\.1/g, "")
        .replace(/2\.0/g, "")
        .replace(/1\.5/g, "")
        .replace(/v\d+(\.\d+)*/g, "") // remove v1.0, v11.7 etc
        .replace(/[\(\)]/g, "")     // remove parentheses
        .replace(/[\s-]+/g, "")      // remove spaces and dashes
        .trim();
}

