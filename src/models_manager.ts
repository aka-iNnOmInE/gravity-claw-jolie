import * as fs from "fs";
import * as path from "path";
import { config } from "./config.js";

interface ModelInfo {
    id: string;
    priority: number;
    vision?: boolean;
    description?: string;
}

interface FailureEntry {
    modelId: string;
    timestamp: number;
}

const MODELS_FILE = path.join(process.cwd(), "save", "models.json");
const COOL_OFF_MS = 10 * 60 * 1000; // 10 minutes

class ModelsManager {
    private models: ModelInfo[] = [];
    private failures: Map<string, number> = new Map();

    constructor() {
        this.loadModels();
    }

    private loadModels() {
        try {
            if (fs.existsSync(MODELS_FILE)) {
                const data = fs.readFileSync(MODELS_FILE, "utf-8");
                this.models = JSON.parse(data);
                // Sort by priority descending
                this.models.sort((a, b) => b.priority - a.priority);
            } else {
                // Fallback to config default if file doesn't exist
                this.models = [{ id: config.model, priority: 1 }];
            }
        } catch (error) {
            console.error("❌ Failed to load models.json:", error);
            this.models = [{ id: config.model, priority: 1 }];
        }
    }

    /**
     * Returns the best available model.
     * Respects cool-off periods for failed models.
     */
    getBestModel(excludeIds: Set<string> = new Set(), requireVision: boolean = false): string {
        const now = Date.now();

        for (const model of this.models) {
            if (excludeIds.has(model.id)) continue;
            if (requireVision && !model.vision) continue;

            const lastFailure = this.failures.get(model.id);
            if (lastFailure && now - lastFailure < COOL_OFF_MS) {
                // In cool-off, skip unless it's the only one left
                continue;
            }

            return model.id;
        }

        // If everything is in cool-off or excluded, just return the highest priority one regardless
        // (But filtered by vision if required)
        if (requireVision) {
            const visionModels = this.models.filter(m => m.vision);
            return visionModels[0]?.id || this.models[0]?.id || config.model;
        }
        return this.models[0]?.id || config.model;
    }

    /**
     * Marks a model as failed and starts its cool-off period.
     */
    markAsFailed(modelId: string) {
        console.warn(`  🔴 Marking model ${modelId} as failed. Cool-off started.`);
        this.failures.set(modelId, Date.now());
    }

    /**
     * Returns how many models are currently in cool-off.
     */
    getFailedModelsCount(): number {
        const now = Date.now();
        let count = 0;
        for (const timestamp of this.failures.values()) {
            if (now - timestamp < COOL_OFF_MS) count++;
        }
        return count;
    }

    getAllModels(): ModelInfo[] {
        return this.models;
    }
}

export const modelsManager = new ModelsManager();
