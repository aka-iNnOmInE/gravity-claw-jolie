import * as fs from "fs";
import * as path from "path";
import { config } from "./config.js";
import { globalUserSettings } from "./settings.js";

interface ModelInfo {
    id: string;
    priority: number;
    vision?: boolean;
    description?: string;
    successCount: number;
    failCount: number;
    inputPrice?: number;  // $/1M tokens
    outputPrice?: number; // $/1M tokens
    ratings?: {
        logic: number;
        summarization: number;
        creative: number;
        latency: number;
        successRate: number;
    };
    marketScore?: number; // 🌟 3.6.5.10 Industry Reputation (Elo, MMLU, etc.)
    droughtUntil?: number; // Timestamp until which the model is unavailable
}

const MODELS_FILE = path.join(process.cwd(), "save", "models.json");
const COOL_OFF_MS = 10 * 60 * 1000; // 10 minutes

class ModelsManager {
    private models: ModelInfo[] = [];
    private failures: Map<string, number> = new Map();
    private history: string[] = []; // Track recent model usage
    private credits: number = 0;

    constructor() {
        this.loadModels();
        this.loadScoutingRatings();
    }

    private loadScoutingRatings() {
        const RATINGS_FILE = path.join(process.cwd(), "save", "audit", "model_ratings.json");
        try {
            if (fs.existsSync(RATINGS_FILE)) {
                const data = fs.readFileSync(RATINGS_FILE, "utf-8");
                const ratings = JSON.parse(data);
                this.models.forEach(m => {
                    const r = ratings[m.id];
                    if (r) {
                        m.ratings = {
                            logic: r.categoryScores.logic,
                            summarization: r.categoryScores.summarization,
                            creative: r.categoryScores.creative,
                            latency: r.averageLatency,
                            successRate: r.successRate
                        };
                    }
                });
            }
        } catch (e) {
            console.error("⚠️ [MODELS] Failed to load scouting ratings:", e);
        }
    }

    private loadModels() {
        try {
            if (fs.existsSync(MODELS_FILE)) {
                const data = fs.readFileSync(MODELS_FILE, "utf-8");
                const parsed = JSON.parse(data);
                
                if (Array.isArray(parsed)) {
                    // Legacy format: just models
                    this.models = parsed;
                    this.credits = 0;
                } else {
                    // New format: { models, credits }
                    this.models = parsed.models || [];
                    this.credits = parsed.credits || 0;
                }

                // 🧹 V35 - State Sanitizer (Migration & Cleanup)
                this.sanitizeState();

                this.models.forEach(m => {
                    if (m.successCount === undefined) m.successCount = 0;
                    if (m.failCount === undefined) m.failCount = 0;
                });
                this.sortModels();
            } else {
                this.models = [
                    { id: "anthropic/claude-3.5-sonnet", priority: 100, vision: true, successCount: 0, failCount: 0, inputPrice: 3.0, outputPrice: 15.0 },
                    { id: "google/gemini-2.0-flash-001", priority: 90, vision: true, successCount: 0, failCount: 0, inputPrice: 0.1, outputPrice: 0.4 },
                    { id: "anthropic/claude-3.5-haiku", priority: 80, vision: false, successCount: 0, failCount: 0, inputPrice: 0.25, outputPrice: 1.25 },
                    // 🌟 Free Models Tier (Expanded for High Availability)
                    { id: "meta-llama/llama-3.1-8b-instruct:free", priority: 75, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "arcee-ai/trinity-large-preview:free", priority: 74, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "google/gemma-2-9b-it:free", priority: 73, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "mistralai/mistral-7b-instruct:free", priority: 72, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "microsoft/phi-3-mini-128k-instruct:free", priority: 71, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "google/gemma-7b-it:free", priority: 70, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "meta-llama/llama-3-8b-instruct:free", priority: 69, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "qwen/qwen-2-7b-instruct:free", priority: 68, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "huggingfaceh4/zephyr-7b-beta:free", priority: 67, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "sophosympatheia/midnight-miqu-7b-v1.5:free", priority: 66, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "microsoft/phi-3-medium-128k-instruct:free", priority: 65, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 },
                    { id: "open-orca/mistral-7b-openorca:free", priority: 64, vision: false, successCount: 0, failCount: 0, inputPrice: 0, outputPrice: 0 }
                ];
                this.saveModels();
            }
        } catch (error) {
            console.error("❌ Failed to load models.json:", error);
            this.models = [{ id: config.model, priority: 1, successCount: 0, failCount: 0 }];
        }
    }

    private sortModels() {
        this.models.sort((a, b) => {
            if (b.priority !== a.priority) return b.priority - a.priority;
            const rateA = a.successCount / (a.successCount + a.failCount || 1);
            const rateB = b.successCount / (b.successCount + b.failCount || 1);
            return rateB - rateA;
        });
    }

    private saveModels() {
        try {
            const dir = path.dirname(MODELS_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const data = {
                models: this.models,
                credits: this.credits
            };
            fs.writeFileSync(MODELS_FILE, JSON.stringify(data, null, 2));
        } catch (e) {
            console.error("❌ Failed to save models.json:", e);
        }
    }

    getBestModel(options: { 
        excludeIds?: Set<string>, 
        requireVision?: boolean, 
        userId?: number, 
        category?: "logic" | "summarization" | "creative", 
        isScouting?: boolean, 
        stabilityRequired?: boolean 
    } = {}): string | null {
        const { 
            excludeIds = new Set<string>(), 
            requireVision = false, 
            userId, 
            category, 
            isScouting = false, 
            stabilityRequired = false 
        } = options;
        const now = Date.now();
        
        const settings = userId ? globalUserSettings[userId] : Object.values(globalUserSettings)[0];
        const isMagicMode = settings?.magicModeEnabled ?? false;
        let sortedModels = [...this.models];

        // 🧠 ALWAYS prioritize Intelligence (Scouting Scores + Market Standing)
        sortedModels.sort((a, b) => {
            const scoreSum = (m: any) => {
                const s = m.ratings || {};
                const localBase = (category === "logic" ? s.logic : 
                                 category === "creative" ? s.creative : 
                                 category === "summarization" ? s.summarization : 
                                 ((s.logic || 0) + (s.creative || 0) + (s.summarization || 0)) / 3) || 0;
                
                const marketBase = (m.marketScore || 70) / 100;
                
                // ⚖️ 60/40 Weighting (Local Benchmarks / Global Reputation)
                const combinedScore = (localBase * 0.6) + (marketBase * 0.4);
                
                return combinedScore * (s.successRate || 0.5);
            };

            const scoreA = scoreSum(a);
            const scoreB = scoreSum(b);

            // 1. Better combined score wins
            if (scoreB !== scoreA) return scoreB - scoreA;
            
            // 2. Manual Priority as fallback (Tie-breaker)
            if (b.priority !== a.priority) return b.priority - a.priority;
            
            // 3. Cheaper wins (Equal score and priority)
            return (a.inputPrice || 0) - (b.inputPrice || 0);
        });

        // 🦊 Magic Mode Modifier: Force Price = 0 focus
        if (isMagicMode && !stabilityRequired) {
            sortedModels.sort((a, b) => {
                const isAFree = (a.inputPrice === 0);
                const isBFree = (b.inputPrice === 0);
                if (isAFree !== isBFree) return isAFree ? -1 : 1;
                return 0; // Keep current intelligence-based order within tiers
            });
        }

        const maxInput = settings?.maxInputPrice ?? 999;
        const maxOutput = settings?.maxOutputPrice ?? 999;
        const isBudgetLocked = settings?.budgetLocked || (maxInput === 0 && maxOutput === 0);

        // Ensure we have a valid array of models before looping
        const modelsToTry = sortedModels || [...this.models];

        for (const model of modelsToTry) {
            if (excludeIds.has(model.id)) continue;
            if (requireVision && !model.vision) continue;
            
            // Hard Price Filter (Relaxed if Heinz explicitly requested stability via 'Ja')
            if (!stabilityRequired) {
                if (model.inputPrice !== undefined && model.inputPrice > maxInput) continue;
                if (model.outputPrice !== undefined && model.outputPrice > maxOutput) continue;
            }

            // 🛡️ Operation vs Scouting Protection
            if (!isScouting && model.priority < 75 && (model.inputPrice === 0 || model.id.endsWith(":free"))) {
                // Check for Promotion: If a model has > 10 successes and > 90% success rate, it's considered stable
                const total = model.successCount + model.failCount;
                const rate = model.successCount / (total || 1);
                
                if (total < 10 || rate < 0.9) {
                    // console.log(`  🛡️ [MODELS] Skipping experimental ${model.id} (Success Rate: ${(rate * 100).toFixed(1)}%, Calls: ${total})`);
                    continue;
                }
                // console.log(`  🌟 [MODELS] Including PROMOTED stable free model: ${model.id}`);
            }

            const lastFailure = this.failures.get(model.id);
            if (lastFailure && now - lastFailure < COOL_OFF_MS) continue;

            // 🛡️ Drought Filter: Skip models in long-term lockout
            if (model.droughtUntil && now < model.droughtUntil) {
                // console.log(`  🕯️ [MODELS] Skipping ${model.id} due to drought (Remaining: ${Math.round((model.droughtUntil - now) / 60000)}m)`);
                continue;
            }

            return model.id;
        }

        // --- IMPROVED FAIL-OVER: If all preferred models failed/too expensive ---
        if (isBudgetLocked) {
            // SEARCH FOR ANY OTHER FREE MODEL AS LAST RESORT
            const freeFallbacks = this.models.filter(m => 
                (m.inputPrice === 0 && m.outputPrice === 0) && !excludeIds.has(m.id)
            );
            
            // Try even those in cool-off if we have NO OTHER choice but MUST stay free
            if (freeFallbacks.length > 0) {
                // Pick the one with the oldest failure if all are in cool-off
                freeFallbacks.sort((a, b) => (this.failures.get(a.id) || 0) - (this.failures.get(b.id) || 0));
                return freeFallbacks[0].id;
            }

            console.warn("  ⚠️ [MODELS] Budget is locked to $0 and NO free models are available!");
            return null; // Better than falling back to paid models
        }

        // Original fallback for UNLOCKED budgets
        return this.models[0]?.id || config.model;
    }

    /**
     * Returns models that would be better (higher priority/success) but are filtered by price.
     */
    getConsultationInfo(userId?: number) {
        const settings = userId ? globalUserSettings[userId] : Object.values(globalUserSettings)[0];
        if (!settings) return [];

        const maxInput = settings?.maxInputPrice ?? 999;
        const maxOutput = settings?.maxOutputPrice ?? 999;

        return this.models.filter(m => 
            (m.inputPrice !== undefined && m.inputPrice > maxInput) || 
            (m.outputPrice !== undefined && m.outputPrice > maxOutput)
        ).sort((a, b) => b.priority - a.priority);
    }

    updatePrices(modelId: string, input: number, output: number) {
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.inputPrice = input;
            model.outputPrice = output;
            this.saveModels();
        }
    }

    markAsSuccess(modelId: string) {
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.successCount++;
            
            // Track history
            this.history = [modelId, ...this.history.filter(h => h !== modelId)].slice(0, 10);
            
            this.sortModels();
            this.saveModels();
        }
    }

    markAsFailed(modelId: string) {
        this.failures.set(modelId, Date.now());
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.failCount++;
            this.saveModels();
        }
    }

    setPriority(modelId: string, priority: number) {
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.priority = priority;
            this.sortModels();
            this.saveModels();
        } else {
            this.models.push({ id: modelId, priority, successCount: 0, failCount: 0 });
            this.sortModels();
            this.saveModels();
        }
    }

    /**
     * Sets a long-term lockout (drought) for a model.
     * @param modelId The ID of the model.
     * @param durationHours How many hours to lock out.
     */
    setDrought(modelId: string, durationHours: number) {
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.droughtUntil = Date.now() + (durationHours * 60 * 60 * 1000);
            console.log(`⚠️ [MODELS] Drought set for ${modelId} until ${new Date(model.droughtUntil).toLocaleString()}`);
            this.saveModels();
        }
    }

    clearDrought(modelId: string) {
        const model = this.models.find(m => m.id === modelId);
        if (model) {
            model.droughtUntil = undefined;
            this.saveModels();
        }
    }

    /**
     * 🧹 V35 - State Sanitizer (Heinz Standard)
     * Cleans up logical echoes and stale data from previous versions.
     */
    private sanitizeState() {
        const now = Date.now();
        const MAX_DROUGHT_MS = 60 * 60 * 1000; // Max 1 hour safety limit
        let changed = false;

        this.models.forEach(m => {
            if (m.droughtUntil) {
                // Remove expired droughts
                if (now >= m.droughtUntil) {
                    delete m.droughtUntil;
                    changed = true;
                } 
                // Cap excessive droughts (Legacy Echoes)
                else if (m.droughtUntil - now > MAX_DROUGHT_MS) {
                    console.log(`  🧹 [SANITY] Capping excessive drought for ${m.id} to 1 hour (was: ${Math.round((m.droughtUntil - now) / 60000)}m)`);
                    m.droughtUntil = now + MAX_DROUGHT_MS;
                    changed = true;
                }

                // Rule: Safety Net (Paid Models) should NEVER be locked out more than 10 minutes
                const isPaid = (m.inputPrice !== undefined && m.inputPrice > 0);
                if (isPaid && m.droughtUntil && m.droughtUntil - now > 10 * 60 * 1000) {
                   console.log(`  🛡️ [SANITY] Fixing Safety-Net accessibility for ${m.id}`);
                   m.droughtUntil = now + (10 * 60 * 1000);
                   changed = true;
                }
            }

            if (m.successCount === undefined) { m.successCount = 0; changed = true; }
            if (m.failCount === undefined) { m.failCount = 0; changed = true; }
        });

        if (changed) {
            console.log("✅ [SANITY] State-Sanitization complete. Clean logic mirrors data.");
            this.saveModels();
        }
    }

    updateCredits(amount: number) {
        this.credits = amount;
        this.saveModels();
    }

    getCredits() {
        return this.credits;
    }

    getFailedModelsCount() {
        return this.failures.size;
    }

    getAllModels(): ModelInfo[] {
        return this.models;
    }

    getModelInfo(modelId: string): ModelInfo | undefined {
        return this.models.find(m => m.id === modelId);
    }

    /**
     * Finds the next best candidate for scouting.
     * Prioritizes free models that haven't been tested recently.
     */
    getScoutingCandidate(onlyFree: boolean = true): string | null {
        const candidates = this.models.filter(m => {
            if (onlyFree && (m.inputPrice !== 0 || m.outputPrice !== 0)) return false;
            return true;
        });

        if (candidates.length === 0) return null;

        // For now, we just pick the one with the lowest total usage (success+fail)
        // or one that hasn't been tested yet.
        return candidates.sort((a, b) => (a.successCount + a.failCount) - (b.successCount + b.failCount))[0].id;
    }

    /**
     * Fetches the current list of models from OpenRouter and adds new free models to our database.
     */
    async discoverNewModels() {
        console.log("📡 [MODELS] Starting auto-discovery for new free models...");
        try {
            const response = await fetch("https://openrouter.ai/api/v1/models");
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            
            const data: any = await response.json();
            if (!data || !Array.isArray(data.data)) throw new Error("Invalid response format");

            let addedCount = 0;
            const existingIds = new Set(this.models.map(m => m.id));

            for (const m of data.data) {
                // Focus on :free models OR extremely cheap ones (within $0.50 default logic)
                const inputPrice = m.pricing ? parseFloat(m.pricing.prompt) * 1000000 : 0;
                const outputPrice = m.pricing ? parseFloat(m.pricing.completion) * 1000000 : 0;
                
                const isCandidate = m.id.endsWith(":free") || inputPrice <= 1.50; // Respect Heinz's high-end limit
                
                if (isCandidate && !existingIds.has(m.id)) {
                    this.models.push({
                        id: m.id,
                        priority: 5,
                        vision: m.architecture?.modality === "multimodal" || m.description?.toLowerCase().includes("vision"),
                        successCount: 0,
                        failCount: 0,
                        inputPrice,
                        outputPrice,
                        description: m.description
                    });
                    addedCount++;
                }
            }

            if (addedCount > 0) {
                console.log(`✅ [MODELS] Auto-discovery complete. Added ${addedCount} new free models.`);
                this.sortModels();
                this.saveModels();
            } else {
                console.log("✨ [MODELS] Auto-discovery complete. No new free models found.");
            }
        } catch (error: any) {
            console.error("❌ [MODELS] Auto-discovery failed:", error.message);
        }
    }

    getModelHistory(): string[] {
        return this.history;
    }
}

export const modelsManager = new ModelsManager();
