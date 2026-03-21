import { config } from "../config.js";
import { modelsManager } from "../models_manager.js";

export const getOpenRouterAnalytics = {
    name: "get_openrouter_analytics",
    description: "Holt aktuelle Daten von OpenRouter ab (Credits, Modelle, Preise) und aktualisiert den internen ModelsManager.",
    inputSchema: {
        type: "object",
        properties: {
            refresh: { type: "boolean", description: "Ob die Daten erzwungen neu geladen werden sollen." }
        }
    },
    execute: async ({ refresh }: { refresh?: boolean }) => {
        try {
            // 1. Fetch Auth Info (Usage/Limit)
            const authRes = await fetch("https://openrouter.ai/api/v1/auth/key", {
                headers: { Authorization: `Bearer ${config.openRouterApiKey}` }
            });
            const authData: any = await authRes.json();

            // 2. Fetch Models (for Pricing)
            const modelsRes = await fetch("https://openrouter.ai/api/v1/models");
            const modelsData: any = await modelsRes.json();

            // 3. Fetch Credits (Prepaid Balance if any)
            // Note: If authData usage/limit exists, we use that as fallback
            let balance = 0;
            try {
                const creditsRes = await fetch("https://openrouter.ai/api/v1/credits", {
                    headers: { Authorization: `Bearer ${config.openRouterApiKey}` }
                });
                const creditsData: any = await creditsRes.json();
                if (creditsData.data) {
                    // Based on screenshot, balance is total_credits - total_usage
                    balance = (creditsData.data.total_credits || 0) - (creditsData.data.total_usage || 0);
                }
            } catch (e) {
                balance = (authData.data?.limit || 0) - (authData.data?.usage || 0);
            }

            modelsManager.updateCredits(balance);

            // Update internal model prices
            const fetchedModels = modelsData.data || [];
            for (const m of fetchedModels) {
                // OpenRouter pricing is in USD per token (I think), but we want $/1M
                // Actually OpenRouter returns prices in $/1k tokens in some places, 
                // but the API v1/models returns prompt/completion in decimal
                // We multiply by 1,000,000
                const inputPrice = (parseFloat(m.pricing?.prompt) || 0) * 1000000;
                const outputPrice = (parseFloat(m.pricing?.completion) || 0) * 1000000;
                modelsManager.updatePrices(m.id, inputPrice, outputPrice);
            }

            const result = {
                credits: balance,
                usage: authData.data?.usage || 0,
                limit: authData.data?.limit || 0,
                modelsCount: fetchedModels.length
            };

            return JSON.stringify(result, null, 2);
        } catch (error: any) {
            return `Fehler beim Abrufen der OpenRouter-Daten: ${error.message}`;
        }
    }
};

export const setModelPriority = {
    name: "set_model_priority",
    description: "Ändert die Priorität eines Modells im ModelsManager.",
    inputSchema: {
        type: "object",
        properties: {
            modelId: { type: "string", description: "Die ID des Modells (z.B. 'anthropic/claude-3.5-sonnet')." },
            priority: { type: "number", description: "Der neue Prioritätswert (höher = bevorzugt)." }
        },
        required: ["modelId", "priority"]
    },
    execute: async ({ modelId, priority }: { modelId: string, priority: number }) => {
        modelsManager.setPriority(modelId, priority);
        return `✅ Priorität für ${modelId} wurde auf ${priority} gesetzt und gespeichert.`;
    }
};
