import { EventEmitter } from "events";

export interface DashUpdateData {
    task?: string;
    radius?: string;
    checkpoint?: string;
    plan?: string[];
    memory?: number;
    step?: number;
    max_steps?: number;
    cronTasks?: any[];
    channels?: { id: number; title: string; status: string }[];
    skills?: string[];
    credits?: number;
    activeModel?: string;
    activeModelPrices?: { input: number; output: number };
    chatMessage?: { role: 'user' | 'assistant'; text: string; type: 'text' | 'voice' | 'image'; sender?: string; timestamp: number; audio?: string };
    latency?: number;
    uptime?: number;
    integrity?: string;
    modelHistory?: string[];
    voipStatus?: string;
    dbStatus?: string;
    guardianStatus?: string;
    loopLag?: number;

    consistencyCheck?: string;
    systemMessage?: string;
    systemStatus?: string;
    modelQuotas?: Record<string, { bars: number; label: string; refreshMin: number; tier: string; specialty: string; droughtUntil?: number }>;
    heartbeat?: {
        timestamp: number;
        status: "healthy" | "degraded" | "critical";
        checks: { name: string; status: string; message: string }[];
        tickDurationMs: number;
    };
    sessionUsage?: {
        input_tokens: number;
        output_tokens: number;
        cost_usd: number;
        usecase: string;
    };
    quotaAnalytics?: any;
    wikiUpdate?: any;
}

class DashboardEmitter extends EventEmitter {}

export const dashEvents = new DashboardEmitter();

export function emitDashUpdate(data: DashUpdateData) {
    dashEvents.emit("dash_update", data);
}
