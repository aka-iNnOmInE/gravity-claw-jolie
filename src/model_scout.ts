import * as fs from "fs";
import * as path from "path";
import { modelsManager } from "./models_manager.js";
import { chat, type Message, type LLMResponse, BudgetExceededError } from "./llm.js";
import { config } from "./config.js";
import { dashEvents } from "./dash-events.js";

const RATINGS_FILE = path.join(process.cwd(), "save", "audit", "model_ratings.json");

export interface BenchmarkResult {
    timestamp: number;
    latency: number;
    tokensPerSec: number;
    success: boolean;
    category: "logic" | "summarization" | "creative";
    outputSnippet: string;
    goldenScore?: number; // 0-10, if evaluated by a premium model
}

export interface ModelRating {
    modelId: string;
    lastTested: number;
    averageLatency: number;
    successRate: number; // 0-1
    categoryScores: {
        logic: number;
        summarization: number;
        creative: number;
    };
    history: BenchmarkResult[];
}

class ModelScout {
    private ratings: Map<string, ModelRating> = new Map();

    constructor() {
        this.loadRatings();
    }

    private loadRatings() {
        try {
            if (fs.existsSync(RATINGS_FILE)) {
                const data = fs.readFileSync(RATINGS_FILE, "utf-8");
                const parsed = JSON.parse(data);
                Object.keys(parsed).forEach(id => this.ratings.set(id, parsed[id]));
            }
        } catch (e) {
            console.error("❌ Failed to load model_ratings.json:", e);
        }
    }

    private saveRatings() {
        try {
            const dir = path.dirname(RATINGS_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const obj: any = {};
            this.ratings.forEach((v, k) => obj[k] = v);
            fs.writeFileSync(RATINGS_FILE, JSON.stringify(obj, null, 2));
        } catch (e) {
            console.error("❌ Failed to save model_ratings.json:", e);
        }
    }

    async scoutModel(modelId: string): Promise<boolean> {
        const categories: Array<"logic" | "summarization" | "creative"> = ["logic", "summarization", "creative"];
        const category = categories[Math.floor(Math.random() * categories.length)];
        
        const prompts = {
            logic: "Solve this briefly: If a red house is made of red bricks and a blue house is made of blue bricks, what is a greenhouse made of?",
            summarization: "Summarize this in exactly 20 words: The rapid advancement of artificial intelligence has led to the creation of autonomous agents capable of performing complex tasks previously reserved for humans. These agents use large language models to reason and interact with their environment.",
            creative: "Write a 2-sentence micro-story about a robot that learns to enjoy the smell of rain."
        };

        console.log(`📡 [SCOUT] Testing model ${modelId} in category: ${category}...`);
        
        const startTime = Date.now();
        let result: any;
        try {
            const messages: Message[] = [{ role: "user", content: prompts[category] }];
            const systemPrompt = "You are a benchmarking assistant. Provide concise, accurate responses.";

            // 🛡️ Fix #4: Use Promise.race for effective timeout
            const timeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error(`Scout timeout: ${modelId} took >30s`)), 30000)
            );

            const response: LLMResponse = await Promise.race([
                chat(messages, systemPrompt, [], modelId),
                timeoutPromise
            ]);

            const latency = Date.now() - startTime;
            
            const text = response.content.filter(c => c.type === 'text').map(t => (t as any).text).join(" ");
            
            const benchmark: BenchmarkResult = {
                timestamp: Date.now(),
                latency,
                tokensPerSec: (text.length || 0) / (latency / 1000),
                success: true,
                category,
                outputSnippet: text.substring(0, 100)
            };

            this.updateRating(modelId, benchmark);
            
            // 🌟 V6.5 Fix: Link scout results to ModelsManager for promotion
            modelsManager.markAsSuccess(modelId);
            
            // Sporadic Golden Validation (5% chance)
            if (Math.random() < 0.05) {
                await this.validateWithGoldenModel(modelId, category, text);
            }

            console.log(`✅ [SCOUT] ${modelId} tested. Latency: ${latency}ms`);
            
            // Emit live update to dashboard
            dashEvents.emit("scouting_update", this.getAllRatings());
            
            return true;

        } catch (error) {
            console.error(`❌ [SCOUT] Model ${modelId} failed benchmark:`, error);
            this.updateRating(modelId, {
                timestamp: Date.now(),
                latency: 0,
                tokensPerSec: 0,
                success: false,
                category,
                outputSnippet: "FAILED"
            });
            return false;
        }
    }

    private updateRating(modelId: string, result: BenchmarkResult) {
        let r = this.ratings.get(modelId);
        if (!r) {
            r = {
                modelId,
                lastTested: 0,
                averageLatency: 0,
                successRate: 0,
                categoryScores: { logic: 0, summarization: 0, creative: 0 },
                history: []
            };
        }

        r.history.push(result);
        if (r.history.length > 50) r.history.shift(); // Keep last 50 runs

        r.lastTested = result.timestamp;
        
        const successes = r.history.filter(h => h.success).length;
        r.successRate = successes / r.history.length;
        
        const avgLat = r.history.reduce((a, b) => a + (b.latency || 0), 0) / r.history.length;
        r.averageLatency = avgLat;

        // 🛡️ Fix #5: Update category score as normalized average, not simple counter
        if (result.success) {
            const catTests = r.history.filter(h => h.category === result.category);
            const catSuccesses = catTests.filter(h => h.success).length;
            r.categoryScores[result.category] = catSuccesses / Math.max(catTests.length, 1);
        }

        this.ratings.set(modelId, r);
        this.saveRatings();
    }

    private async validateWithGoldenModel(modelId: string, category: string, output: string) {
        console.log(`✨ [SCOUT] Running Golden Validation for ${modelId}...`);
        try {
            const goldenModel = "anthropic/claude-3.5-sonnet";
            const evaluationPrompt = `Rate the following response from an AI model on a scale of 0 to 10 for accuracy and quality in the category '${category}'. 
            Output ONLY the number.
            
            Response: "${output}"`;

            const messages: Message[] = [{ role: "user", content: evaluationPrompt }];
            const evalResult = await chat(messages, "You are a quality judge.", [], goldenModel);

            const evalText = evalResult.content.filter(c => c.type === 'text').map(t => (t as any).text).join(" ");
            const score = parseInt(evalText.trim() || "0");
            
            const r = this.ratings.get(modelId);
            if (r && r.history.length > 0) {
                r.history[r.history.length - 1].goldenScore = score;
                this.saveRatings();
            }
        } catch (e: any) {
            console.error("❌ Golden Validation failed:", e);
            
            if (e instanceof BudgetExceededError || (e.message && e.message.includes("budget"))) {
                console.log("⚠️ [SCOUT] Budget/Price limit blocked Golden Validation. Notifying user...");
                dashEvents.emit("qa_budget_required", { modelId, category });
            }
        }
    }

    getAllRatings(): Record<string, ModelRating> {
        const obj: Record<string, ModelRating> = {};
        this.ratings.forEach((v, k) => obj[k] = v);
        return obj;
    }

    getReport(): string {
        let report = `# Jolie Model Scouting Report - ${new Date().toLocaleDateString()}\n\n`;
        report += `Total Models Scouted: ${this.ratings.size}\n\n`;
        
        report += `## Top 3 Free Performers (Logic)\n`;
        const topLogic = Array.from(this.ratings.values())
            .filter(r => r.modelId.includes(":free"))
            .sort((a, b) => b.categoryScores.logic - a.categoryScores.logic)
            .slice(0, 3);
        topLogic.forEach(m => report += `- **${m.modelId}**: Score ${m.categoryScores.logic}, Avg Latency: ${Math.round(m.averageLatency)}ms\n`);

        report += `\n## Reliability (Availability)\n`;
        this.ratings.forEach(r => {
            report += `- ${r.modelId}: ${Math.round(r.successRate * 100)}%\n`;
        });

        return report;
    }
}

export const modelScout = new ModelScout();
