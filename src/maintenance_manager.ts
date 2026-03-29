import { TelegramClient, Api } from "telegram";
import { Server } from "socket.io";
import { emitDashUpdate } from "./dash-events.js";
import { modelsManager } from "./models_manager.js";
import { getOpenRouterAnalytics } from "./tools/manage-models.js";
import { config } from "./config.js";
import { VoIPManager } from "./voip-manager.js";
import * as fs from "fs";
import * as path from "path";
import Database from "better-sqlite3";
import { getModelQuotas, AG_MODEL_REGISTRY } from "./usage_tracker.js";
import { getAllTasks } from "./scheduler.js";
import { diagnostics } from "./diagnostics.js";
import { canLog } from "./bot.js";
import { globalUserSettings } from "./settings.js";

export class MaintenanceManager {
    private static instance: MaintenanceManager;
    private client: TelegramClient | null = null;
    private io: Server | null = null;
    private startupTime: number = Math.floor(Date.now() / 1000);
    private lastLatencyMs: number = -1;
    private lastCreditSync: number = 0;
    private isStarted: boolean = false;
    private channels: any[] = [];
    private lastLagCheck: number = Date.now();
    private lastDashData: any = null;

    private constructor() {}

    public static getInstance(): MaintenanceManager {
        if (!MaintenanceManager.instance) {
            MaintenanceManager.instance = new MaintenanceManager();
        }
        return MaintenanceManager.instance;
    }

    public start(client: TelegramClient, io?: Server, channels?: any[]) {
        this.client = client;
        if (io) this.io = io;
        if (channels) this.channels = channels;

        if (this.isStarted) {
            console.log("  🔄 [MAINTENANCE] Manager re-synced with IO/Channels.");
            this.fastUpdate().catch(() => {}); // Force refresh for new IO
            return;
        }
        this.isStarted = true;

        console.log("  🛠️ [MAINTENANCE] Manager started.");
        
        // 🚀 Immediate Pulse for instant session sync
        this.fastUpdate().catch(err => console.error("❌ [MAINTENANCE] Initial pulse failed:", err));

        // 🟢 5s Loop: Fast Dashboard Updates (Credits, Skills, Status)
        setInterval(() => this.fastUpdate(), 5000);

        // 🟠 30s Loop: Connectivity & Latency
        setInterval(() => this.connectivityCheck(), 30000);

        // 🔴 5m Loop: Credit Sync
        setInterval(() => this.creditSync(), 5 * 60 * 1000);

        // 🛡️ 1s Loop: Event Loop Lag Sentinel
        setInterval(() => this.monitorLag(), 1000);
    }

    private monitorLag() {
        const now = Date.now();
        const delta = now - this.lastLagCheck;
        const lag = delta - 1000; // Expected 1000ms
        
        if (lag > 2000) {
            const msg = `⚠️ [PERF] Heavy Event Loop Lag detected: ${lag}ms (Actual: ${delta}ms)`;
            console.warn(msg);
            diagnostics.trace("SYSTEM", "Lag", msg, { lagMs: lag, actualDelta: delta });
        }
        
        this.lastLagCheck = now;
    }

    private async fastUpdate() {
        try {
            const bestModel = modelsManager.getBestModel() ?? "none";
            const modelInfo = modelsManager.getModelInfo(bestModel);
            const skills = this.getSkills();
            
            let integrity = "Exzellent";
            if (skills.length === 0) integrity = "Warnung: Keine Skills geladen";
            else if (skills.length < 3) integrity = "OK (Eingeschränkt)";

            // ─── Deep Health Probes ────────────────────────────────
            let voipStatus = "Offline";
            try {
                const alive = await VoIPManager.getInstance().ping();
                voipStatus = alive ? "Online" : "Offline";
            } catch { voipStatus = "Offline"; }

            let dbStatus = "OK";
            try {
                const dbPath = path.join(process.cwd(), "save", "memory.sqlite");
                if (!fs.existsSync(dbPath)) {
                    dbStatus = "Missing";
                }
            } catch { dbStatus = "Error"; }

            let guardianStatus = "Unknown";
            try {
                const gLog = path.join(process.cwd(), "save", "audit", "guardian.log");
                if (fs.existsSync(gLog)) {
                    const stat = fs.statSync(gLog);
                    const ageMs = Date.now() - stat.mtimeMs;
                    guardianStatus = ageMs < 600_000 ? "Active" : "Stale"; // Increased tolerance to 10m
                } else { guardianStatus = "Not Running"; }
            } catch { guardianStatus = "Error"; }

            const memUsage = process.memoryUsage();
            const memoryPercentage = (memUsage.heapUsed / memUsage.heapTotal) * 100;
            const cronTasks = getAllTasks().filter(t => t.is_active === 1);

            const dashData: any = {
                skills,
                integrity,
                channels: this.channels,
                credits: modelsManager.getCredits(),
                activeModel: bestModel,
                activeModelPrices: modelInfo ? { input: modelInfo.inputPrice || 0, output: modelInfo.outputPrice || 0 } : undefined,
                uptime: Math.floor(Date.now() / 1000) - this.startupTime,
                latency: this.lastLatencyMs,
                memory: memoryPercentage,
                cronTasks,
                voipStatus,
                dbStatus,
                guardianStatus,
                modelHistory: modelsManager.getModelHistory(),
                scoutingMatrix: this.getScoutingMatrix(),
                modelQuotas: (() => {
                    const quotas = getModelQuotas();
                    const merged: any = {};
                    for (const [key, reg] of Object.entries(AG_MODEL_REGISTRY)) {
                        try {
                            const modelData = modelsManager.getModelInfo(reg.id);
                            merged[key] = { 
                                bars: quotas[key]?.bars ?? 5, 
                                label: reg.label, 
                                refreshMin: reg.refreshMin, 
                                tier: reg.tier,
                                specialty: reg.specialty,
                                droughtUntil: modelData ? modelData.droughtUntil : undefined
                            };
                        } catch (innerE) {
                            console.error(`⚠️ [MAINTENANCE] Quota error for ${key}:`, innerE);
                        }
                    }
                    return merged;
                })()
            };

            // Cache for immediate sync
            this.lastDashData = dashData;

            // 💓 Diagnostik-Log für Heinz
            if (canLog()) {
                const connIcon = this.client && this.client.connected ? "🟢 [CONNECTED]" : "🔴 [DISCONNECTED]";
                console.log(`  💓 [MAINTENANCE] ${connIcon} Pulsing Dashboard Update... (Uptime: ${dashData.uptime}s, Latency: ${dashData.latency}ms)`);
            }

            // 🚀 Event Loop Lag Tracking
            const loopStart = process.hrtime.bigint();
            setImmediate(() => {
                const loopEnd = process.hrtime.bigint();
                const lagMs = Number(loopEnd - loopStart) / 1000000;
                
                // Add lag information to dashData
                const enrichedData = {
                    ...dashData,
                    loopLag: Math.round(lagMs)
                };

                // Broadcast via Event (Centralized)
                emitDashUpdate(enrichedData);

                // Double-Dispatch via direct IO if available (Redundancy)
                if (this.io) {
                    this.io.emit("dash_update", enrichedData);
                    this.io.emit("system_status", { 
                        telegramOnline: this.client && this.client.connected 
                    });
                }
            });
        } catch (error) {
            console.error("❌ [MAINTENANCE] Fatal error in fastUpdate:", error);
            // Even on fatal error, try to emit status if possible
            if (this.io) {
                this.io.emit("system_status", { telegramOnline: this.client && this.client.connected });
            }
        }
    }

    private async connectivityCheck() {
        if (!this.client || !this.client.connected) {
            this.lastLatencyMs = -1;
            return;
        }

        const start = Date.now();
        try {
            await this.client.invoke(new Api.help.GetConfig());
            this.lastLatencyMs = Date.now() - start;
        } catch (e) {
            this.lastLatencyMs = -1;
        }
    }

    private async creditSync() {
        try {
            await getOpenRouterAnalytics.execute({});
            this.lastCreditSync = Date.now();
            console.log("  💰 [MAINTENANCE] Credits synchronized.");
        } catch (e) {
            console.error("  ⚠️ [MAINTENANCE] Credit sync failed:", e);
        }
    }

    private getSkills(): string[] {
        const SKILLS_DIR = path.join(process.cwd(), ".agents", "skills");
        if (!fs.existsSync(SKILLS_DIR)) return [];
        return fs.readdirSync(SKILLS_DIR)
            .filter(f => f.endsWith(".md") && f !== "SKILL_TEMPLATE.md")
            .map(f => f.replace(".md", "").replace(/_/g, " "));
    }

    public getLastDashData(): any {
        return this.lastDashData;
    }

    public getScoutingMatrix(): any {
        const allModels = modelsManager.getAllModels();
        // Fallback to first user settings if multiple
        const settings = Object.values(globalUserSettings)[0] || { maxInputPrice: 0.30 };
        const userLimit = settings.maxInputPrice || 0.30;

        const categories: Array<"overall" | "logic" | "creative"> = ["overall", "logic", "creative"];
        const tiers: Array<"free" | "cheap" | "limit"> = ["free", "cheap", "limit"];

        const matrix: any = {};
        
        categories.forEach(cat => {
            matrix[cat] = {};
            tiers.forEach(tier => {
                const filtered = allModels.filter(m => {
                    const price = m.inputPrice || 0;
                    if (tier === "free") return price === 0;
                    if (tier === "cheap") return price > 0 && price <= 0.05;
                    if (tier === "limit") return price > 0 && price <= userLimit;
                    return false;
                });

                // Helper to get score for sorting
                const getScoreValue = (m: any) => {
                    const r = m.ratings;
                    if (!r) return 0;
                    if (cat === "logic") return r.logic || 0;
                    if (cat === "creative") return r.creative || 0;
                    return ((r.logic || 0) + (r.summarization || 0) + (r.creative || 0)) / 3;
                };

                // Sort by score
                filtered.sort((a, b) => getScoreValue(b) - getScoreValue(a));

                matrix[cat][tier] = filtered.slice(0, 3).map(m => ({
                    id: m.id,
                    shortName: (m.id.split("/").pop() || m.id).replace(":free", ""),
                    score: getScoreValue(m)
                }));
            });
        });

        return matrix;
    }
}
