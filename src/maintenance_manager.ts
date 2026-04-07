import { TelegramClient, Api } from "telegram";
import { Server } from "socket.io";
import { emitDashUpdate, dashEvents } from "./dash-events.js";
import { modelsManager } from "./models_manager.js";
import { getOpenRouterAnalytics } from "./tools/manage-models.js";
import { config } from "./config.js";
import { VoIPManager } from "./voip-manager.js";
import * as fs from "fs";
import * as path from "path";
import Database from "better-sqlite3";
import { getModelQuotas, AG_MODEL_REGISTRY } from "./usage_tracker.js";
import { getAllTasks } from "./scheduler.js";
import * as v8 from "v8";
import { diagnostics } from "./diagnostics.js";
import { HeartbeatEngine } from "./heartbeat_engine.js";
import { canLog } from "./bot.js";
import { globalUserSettings } from "./settings.js";
import { modelScout } from "./model_scout.js";
import { activityManager } from "./activity_manager.js";
import { MemoryManager } from "./memory_manager.js";

const IDLE_THRESHOLD_MS = 10 * 60 * 1000; // 10 Minutes
const SCOUT_INTERVAL_MS = 20 * 60 * 1000; // 20 Minutes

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
    private lastInteraction: number = Date.now();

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

        // 🛡️ Sync with global dashboard events to prevent data loss
        dashEvents.on("dash_update", (data) => {
            if (!this.lastDashData) this.lastDashData = {};
            this.lastDashData = { ...this.lastDashData, ...data };
        });
        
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

        // 📡 20m Loop: Background Scouting (Idle-Detection)
        setInterval(() => this.backgroundScoutingLoop(), SCOUT_INTERVAL_MS);
    }

    public trackInteraction() {
        this.lastInteraction = Date.now();
    }

    private async backgroundScoutingLoop() {
        try {
            // Pick first user settings (Governance default)
            const settings = Object.values(globalUserSettings)[0];
            if (!settings || !settings.backgroundScoutingEnabled) return;

            // Check comprehensive activity (Diagnostics + ToolCalls)
            const isIdle = activityManager.isIdle();
            const messageIdleTime = Date.now() - this.lastInteraction;
            
            // Requires BOTH diagnostic idleness AND no recent manual messages
            if (!isIdle || messageIdleTime < IDLE_THRESHOLD_MS) {
                if (canLog()) {
                    const reason = !isIdle ? "Recent System Activity" : `Recent Message (${Math.round(messageIdleTime/1000/60)}m)`;
                    console.log(`  💤 [SCOUT] Deferred: ${reason}`);
                }
                return;
            }

            console.log(`  📡 [SCOUT] Autonomous background run starting (System is IDLE)...`);
            
            // 1. Proactive Discovery (New models on OpenRouter)
            try {
                await modelsManager.discoverNewModels();
            } catch (e) {
                console.error("  ⚠️ [SCOUT] Discovery failed:", e);
            }

            // 2. Pick next candidate
            const candidateId = modelsManager.getScoutingCandidate();
            if (candidateId) {
                console.log(`  🎯 [SCOUT] Selected candidate: ${candidateId}`);
                await modelScout.scoutModel(candidateId);
            } else {
                console.log("  ✅ [SCOUT] No candidates found. All models documented.");
            }
        } catch (error) {
            console.error("❌ [MAINTENANCE] Background scouting loop error:", error);
        }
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
            const heapStats = v8.getHeapStatistics();
            const memoryPercentage = (memUsage.heapUsed / heapStats.heap_size_limit) * 100;
            const cronTasks = getAllTasks().filter(t => t.is_active === 1);
            const memoryV11 = MemoryManager.getInstance().getStats();
            
            const currentStep = this.lastDashData?.step || 0;
            const currentMax = this.lastDashData?.max_steps || config.maxAgentIterations;

            const dashData: any = {
                skills,
                integrity,
                channels: this.channels,
                credits: modelsManager.getCredits(),
                activeModel: bestModel,
                activeModelPrices: modelInfo ? { input: modelInfo.inputPrice || 0, output: modelInfo.outputPrice || 0 } : undefined,
                uptime: Math.floor(Date.now() / 1000) - this.startupTime,
                latency: this.lastLatencyMs,
                memory: {
                    pct: memoryPercentage,
                    usedMB: Math.round(memUsage.rss / 1024 / 1024),
                    limitMB: Math.round(heapStats.heap_size_limit / 1024 / 1024)
                },
                step: currentStep,
                max_steps: currentMax,
                memoryV11: (() => {
                    const stats = MemoryManager.getInstance().getStats();
                    return {
                        activeFacts: stats.activeFacts,
                        obsoleteFacts: stats.obsoleteFacts,
                        pendingClarify: stats.pendingClarify,
                        lastUpdate: stats.lastUpdate
                    };
                })(),
                cronTasks,
                voipStatus,
                dbStatus,
                guardianStatus,
                modelHistory: modelsManager.getModelHistory(),
                scoutingMatrix: this.getScoutingMatrix(),
                heartbeat: (() => {
                    const snap = HeartbeatEngine.getInstance().getLastSnapshot();
                    if (!snap) return undefined;
                    return {
                        timestamp: snap.timestamp,
                        status: snap.overallStatus,
                        checks: snap.checks,
                        tickDurationMs: 0 // Snapshot-Fallback
                    };
                })(),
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
                                droughtUntil: modelData?.droughtUntil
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

                // 24h Activity Sync
                const activityData = activityManager.get24hActivity();

                // Double-Dispatch via direct IO if available (Redundancy)
                if (this.io) {
                    this.io.emit("dash_update", enrichedData);
                    this.io.emit("activity_sync", { data: activityData });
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

        let ratingsData: any = {};
        try {
            const rPath = path.join(process.cwd(), "save", "audit", "model_ratings.json");
            if (fs.existsSync(rPath)) ratingsData = JSON.parse(fs.readFileSync(rPath, "utf-8"));
        } catch (e) {
            console.error("⚠️ [MAINTENANCE] Failed to read model_ratings.json for Matrix");
        }

        const categories: Array<"overall" | "logic" | "creative"> = ["overall", "logic", "creative"];

        const matrix: any = {};
        
        categories.forEach(cat => {
            // Helper to get score for sorting directly from model_ratings.json
            const getScoreValue = (m: any) => {
                const ratingObj = ratingsData[m.id] || {};
                const s = ratingObj.categoryScores || {};
                
                const localBase = (cat === "logic" ? s.logic : 
                                 cat === "creative" ? s.creative : 
                                 ((s.logic || 0) + (s.creative || 0) + (s.summarization || 0)) / 3) || 0;
                
                const marketBase = (m.marketScore || 70) / 100;
                
                // ⚖️ 60/40 Weighting (Local Benchmarks / Global Reputation)
                const combinedScore = (localBase * 0.6) + (marketBase * 0.4);
                
                // 🌪️ Granularitäts-Faktor: Latenz-Abzug (0.01 pro 1000ms)
                const latencyPenalty = (ratingObj.averageLatency || 0) / 100000;
                const pricePenalty = (m.inputPrice || 0) / 1000;
                
                return Math.max(0, combinedScore - latencyPenalty - pricePenalty);
            };

            // Filter models that are actually working and exclude meta-models
            const filtered = allModels.filter(m => {
                if (m.id === 'auto' || m.id === 'bodybuilder' || m.id === 'openrouter/free') return false;
                if ((m.inputPrice || 0) < 0) return false; // 🛡️ Fail-safe filter for meta-models
                const rawRating = ratingsData[m.id] || {};
                if (rawRating.successRate !== undefined && rawRating.successRate < 0.2) return false;
                return true;
            });

            // Sort by score
            filtered.sort((a, b) => getScoreValue(b) - getScoreValue(a));

            // 🌟 3.6.5.8 Absolute Ranking (Unified List per Category)
            matrix[cat] = filtered.slice(0, 10).map(m => {
                const scoreObj = ratingsData[m.id] || {};
                const catScoreObj = scoreObj.categoryScores || {};
                return {
                    modelId: m.id,
                    price: m.inputPrice || 0,
                    outPrice: m.outputPrice || 0,
                    score: Number((getScoreValue(m) * 100).toFixed(1)),
                    logic: Math.round((catScoreObj.logic || 0) * 100),
                    creative: Math.round((catScoreObj.creative || 0) * 100),
                    latency: Math.round(scoreObj.averageLatency || 0),
                    successRate: scoreObj.successRate !== undefined ? Math.round(scoreObj.successRate * 100) : 100,
                };
            });
        });

        return matrix;
    }
}
