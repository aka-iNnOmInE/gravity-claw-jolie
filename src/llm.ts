import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import type { Tool } from "./tools/index.js";
import { EdgeTTS } from "edge-tts-universal";
import { modelsManager } from "./models_manager.js";
import { diagnostics } from "./diagnostics.js";

// ─── OpenRouter Client (Anthropic-compatible) ──────────────────────────────

const anthropic = new Anthropic({
    apiKey: config.openRouterApiKey,
    baseURL: "https://openrouter.ai/api",
});

export type MessageRole = "user" | "assistant";

export interface Message {
    role: MessageRole;
    content: string | any[]; // Consolidation: can be string or array of blocks
}

export interface LLMResponse {
    content: Anthropic.ContentBlock[];
    stopReason: string | null;
    usage: { inputTokens: number; outputTokens: number };
    modelId: string;
}

export class BudgetExceededError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "BudgetExceededError";
    }
}

/**
 * Send a conversation to Claude using the Anthropic SDK.
 */
async function chatAnthropic(
    messages: Message[],
    systemPrompt: string,
    tools: Tool[],
    modelId: string
): Promise<LLMResponse> {
    const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
    }));

    const response = await anthropic.messages.create({
        model: modelId,
        max_tokens: 4096,
        system: systemPrompt,
        messages: messages as Anthropic.MessageParam[],
        ...(anthropicTools.length > 0 ? { tools: anthropicTools } : {}),
    });

    return {
        content: response.content,
        stopReason: response.stop_reason,
        usage: {
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
        },
        modelId,
    };
}

/**
 * Send a conversation to any model using the OpenAI-compatible OpenRouter API.
 */
async function chatOpenAI(
    messages: Message[],
    systemPrompt: string,
    tools: Tool[],
    modelId: string
): Promise<LLMResponse> {
    const openAiMessages: any[] = [{ role: "system", content: systemPrompt }];

    for (const msg of messages) {
        if (typeof msg.content === "string") {
            openAiMessages.push({ role: msg.role, content: msg.content });
        } else {
            // It's an array of content blocks (Anthropic format)
            // We must CONSOLIDATE these into a single OpenAI message object
            // to satisfy the alternating role requirement (User -> Assistant -> User).
            
            let textOutput = "";
            const toolCalls: any[] = [];
            const toolResults: any[] = [];
            const multiModalContent: any[] = [];

            if (Array.isArray(msg.content)) {
                for (const block of msg.content) {
                    const b = block as any;
                    if (b.type === "text") {
                        textOutput += (textOutput ? "\n" : "") + b.text;
                        multiModalContent.push({ type: "text", text: b.text });
                    } else if (b.type === "image") {
                        // Skip if the image data was already purged in history (to save space)
                        if (typeof b.source?.data === "string" && b.source.data.startsWith("[IMAGE")) {
                            console.log("  [LLM] Skipping purged image block in history.");
                            continue;
                        }
                        // Anthropic to OpenAI Vision format
                        multiModalContent.push({
                            type: "image_url",
                            image_url: {
                                url: `data:${b.source.media_type};base64,${b.source.data}`
                            }
                        });
                    } else if (b.type === "tool_use") {
                        toolCalls.push({
                            id: b.id,
                            type: "function",
                            function: {
                                name: b.name,
                                arguments: JSON.stringify(b.input),
                            },
                        });
                    } else if (b.type === "tool_result") {
                        toolResults.push({
                            role: "tool",
                            tool_call_id: b.tool_use_id,
                            content: b.content,
                        });
                    }
                }
            } else {
                textOutput = msg.content;
            }

            if (msg.role === "user") {
                if (toolResults.length > 0) {
                    openAiMessages.push(...toolResults);
                }
                
                if (multiModalContent.length > 0) {
                    // Vision models need array-based content
                    openAiMessages.push({ role: "user", content: multiModalContent });
                } else if (textOutput) {
                    openAiMessages.push({ role: "user", content: textOutput });
                }
            } else if (msg.role === "assistant") {
                const assistantMsg: any = { role: "assistant", content: textOutput || "" };
                if (toolCalls.length > 0) assistantMsg.tool_calls = toolCalls;
                openAiMessages.push(assistantMsg);
            }
        }
    }

    const body: any = {
        model: modelId,
        messages: openAiMessages,
        max_tokens: 4096,
    };

    if (tools.length > 0) {
        body.tools = tools.map((t) => ({
            type: "function",
            function: {
                name: t.name,
                description: t.description,
                parameters: t.inputSchema,
            },
        }));
    }

    diagnostics.trace("LLM", "Request", `Calling OpenRouter for model: ${modelId}... Body size: ${JSON.stringify(body).length}`);
    let res: Response;
    try {
        diagnostics.trace("LLM", "Fetch_Start", `Starting fetch to OpenRouter...`);
        res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${config.openRouterApiKey}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://gravity-claw.local",
                "X-Title": "Gravity Claw Jolie",
            },
            body: JSON.stringify(body),
            signal: (AbortSignal as any).timeout(180000), // 180s timeout
        });
        diagnostics.trace("LLM", "Fetch_Done", `Fetch finished with status ${res.status}`);
    } catch (fetchErr: any) {
        diagnostics.trace("LLM", "Fetch_Error", `Fetch failed: ${fetchErr.message}`);
        throw fetchErr;
    }

    if (!res.ok) {
        const errorText = await res.text();
        console.error(`❌ OpenRouter HTTP Error ${res.status}:`, errorText);
        
        // Create an error object with a status property for the fallback logic
        const err = new Error(`Chat failed (OpenRouter ${res.status}): ${errorText.slice(0, 200)}`) as any;
        err.status = res.status;
        throw err;
    }

    diagnostics.trace("LLM", "A", "Request successful, parsing JSON...");

    try {
        const data: any = await res.json();
        diagnostics.trace("LLM", "B", "JSON parsed successfully.");
        
        if (!data || !data.choices || data.choices.length === 0) {
            console.error("❌ OpenRouter returned no choices. Data:", JSON.stringify(data));
            modelsManager.markAsFailed(modelId);
            throw new Error(`OpenRouter returned no choices (Model: ${modelId}).`);
        }

        const choice = data.choices[0];
        diagnostics.trace("LLM", "C", "Choice extracted.");

        // Map OpenAI response back to Anthropic-compatible format used by the agent
        const content: Anthropic.ContentBlock[] = [];

        if (choice.message.content !== undefined && choice.message.content !== null) {
            content.push({ type: "text", text: choice.message.content, citations: null });
        }

        if (choice.message.tool_calls) {
            for (const call of choice.message.tool_calls) {
                try {
                    content.push({
                        type: "tool_use",
                        id: call.id,
                        name: call.function.name,
                        input: JSON.parse(call.function.arguments),
                    });
                } catch (e) {
                    console.error("❌ Failed to parse tool arguments:", call.function.arguments);
                }
            }
        }

        diagnostics.trace("LLM", "D", "Response assembly complete.");
        return {
            content,
            stopReason: (choice && choice.finish_reason === "tool_calls") ? "tool_use" : (choice?.finish_reason || "stop"),
            usage: {
                inputTokens: (data && data.usage && data.usage.prompt_tokens) ? data.usage.prompt_tokens : 0,
                outputTokens: (data && data.usage && data.usage.completion_tokens) ? data.usage.completion_tokens : 0,
            },
            modelId: (data && data.model) ? data.model : modelId,
        };
    } catch (err: any) {
        console.error("❌ Error processing OpenRouter response:", err);
        throw new Error(`Cloud API response processing failed: ${err.message}`);
    }
}

/**
 * Direct fallback to Groq when OpenRouter fails with 403/Forbidden.
 */
async function chatGroq(
    messages: Message[],
    systemPrompt: string,
    tools: Tool[],
    modelId: string
): Promise<LLMResponse> {
    const openAiMessages: any[] = [{ role: "system", content: systemPrompt }];

    for (const msg of messages) {
        if (typeof msg.content === "string") {
            openAiMessages.push({ role: msg.role, content: msg.content });
        } else if (Array.isArray(msg.content)) {
            let textOutput = "";
            const toolResults: any[] = [];
            for (const block of msg.content) {
                const b = block as any;
                if (b.type === "text") textOutput += (textOutput ? "\n" : "") + b.text;
                if (b.type === "tool_result") {
                    toolResults.push({
                        role: "tool",
                        tool_call_id: b.tool_use_id,
                        content: b.content,
                    });
                }
            }
            if (msg.role === "user") {
                if (toolResults.length > 0) openAiMessages.push(...toolResults);
                if (textOutput) openAiMessages.push({ role: "user", content: textOutput });
            } else if (msg.role === "assistant") {
                if (textOutput) openAiMessages.push({ role: "assistant", content: textOutput });
            }
        }
    }

    const body: any = {
        model: modelId,
        messages: openAiMessages,
        max_tokens: 4096,
    };

    if (tools.length > 0) {
        body.tools = tools.map((t) => ({
            type: "function",
            function: {
                name: t.name,
                description: t.description,
                parameters: t.inputSchema,
            },
        }));
    }

    diagnostics.trace("LLM", "Groq_Request", `Calling Groq direct for model: ${modelId}...`);
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${config.groqApiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Groq failed (${res.status}): ${errorText.slice(0, 200)}`);
    }

    const data: any = await res.json();
    const choice = data.choices && data.choices[0];
    if (!choice) throw new Error("Groq returned no choices.");

    const content: Anthropic.ContentBlock[] = [];

    if (choice.message.content) {
        content.push({ type: "text", text: choice.message.content, citations: null });
    }

    if (choice.message.tool_calls) {
        for (const call of choice.message.tool_calls) {
            content.push({
                type: "tool_use",
                id: call.id,
                name: call.function.name,
                input: JSON.parse(call.function.arguments),
            });
        }
    }

    return {
        content,
        stopReason: (choice && choice.finish_reason === "tool_calls") ? "tool_use" : (choice?.finish_reason || "stop"),
        usage: {
            inputTokens: data.usage?.prompt_tokens || 0,
            outputTokens: data.usage?.completion_tokens || 0,
        },
        modelId,
    };
}

/**
 * Send a conversation to the configured LLM.
 * Automatically chooses the best client/protocol for the model.
 */
export async function chat(
    messages: Message[],
    systemPrompt: string,
    tools: Tool[] = [],
    modelId?: string,
    triedModels: Set<string> = new Set(),
    onFallback?: (failedModel: string, status: number | string, nextModel: string | null) => void
): Promise<LLMResponse> {
    const activeModel = modelId || modelsManager.getBestModel(triedModels);
    
    if (!activeModel) {
        if (triedModels.size > 0) {
            throw new Error("❌ ALL available models failed or are excluded in this cycle.");
        }
        throw new BudgetExceededError("Kein Modell innerhalb des Budgets verfügbar.");
    }
    const finalModel = activeModel;
    triedModels.add(finalModel);

    try {
        // If it's an Anthropic model, use the official SDK for best tool support
        if (finalModel.startsWith("anthropic/")) {
            return await chatAnthropic(messages, systemPrompt, tools, finalModel);
        }

        // Standard OpenAI-compatible fetch
        return await chatOpenAI(messages, systemPrompt, tools, finalModel);
    } catch (error: any) {
        const status = error.status;
        const isRetryable = status === 403 || status === 404 || status === 429 || status === 500 || status === 503;

        if (isRetryable) {
            modelsManager.markAsFailed(finalModel);

            // Detect if this is a vision task (has image content)
            const isVisionTask = messages.some(m => 
                Array.isArray(m.content) && m.content.some((c: any) => c.type === "image")
            );

            const nextModel = modelsManager.getBestModel(triedModels, isVisionTask);
            if (onFallback) onFallback(finalModel, status, nextModel);

            if (nextModel && !triedModels.has(nextModel)) {
                diagnostics.reportFallback(finalModel, status, nextModel);
                return await chat(messages, systemPrompt, tools, nextModel, triedModels, onFallback);
            }
        }

        throw error;
    }
}

/**
 * Transcribe audio data using a multimodal model (Gemini 2.0 Flash).
 */
export async function transcribeAudio(
    base64Data: string,
    format: string
): Promise<string> {
    console.log(`  🎙️ Transcribing audio (format: ${format}) via Whisper API...`);

    // Convert base64 back to a Buffer for multipart upload
    const audioBuffer = Buffer.from(base64Data, "base64");

    // Build multipart form data
    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: "audio/ogg" });
    formData.append("file", blob, `audio.ogg`);
    formData.append("model", "whisper-large-v3");
    formData.append("language", "de"); // Hint: Austrian German
    formData.append("prompt", "Dies ist ein Diktat auf Österreichisch. Bitte exakt transkribieren. Der Name der Assistentin ist Jolie. Mögliche englische IT-Begriffe: fallback, token, status, tool, bot, server, API, debug.");

    try {
        const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${config.groqApiKey}`,
                // Note: Do NOT set Content-Type header - fetch sets it automatically with boundary for FormData
            },
            body: formData,
        });

        if (!res.ok) {
            const errorText = await res.text();
            console.warn(`  ⚠️ Whisper API error (${res.status}): ${errorText}`);
            throw new Error(`Transcription API error: ${res.status} - ${errorText}`);
        }

        const data: any = await res.json();
        const text = data.text || "";

        if (text.trim()) {
            console.log(`  ✅ Transcription success: "${text.trim()}"`);
            return text.trim();
        }

        throw new Error("Whisper returned empty transcription.");

    } catch (err: any) {
        console.error(`  ❌ Transcription failed: ${err.message}`);
        throw err;
    }
}


/**
 * Normalizes text for more natural speech output (TTS).
 * Expands abbreviations, cleans markdown, and handles special symbols.
 */
function normalizeTextForSpeech(text: string): string {
    return text
        // 1. Strip Emojis
        .replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDC00-\uDFFF])/g, '')
        
        // 2. Strip Fenced Code Blocks (``` ... ```) - Ear-unfriendly
        .replace(/```[\s\S]*?```/g, ' [Code Block ausgelassen] ')

        // 3. Multi-line Cleanup: Buffering lists and blocks
        .split('\n').map(line => {
            let l = line.trim();
            // Replace leading bullets with a natural pause marker (comma)
            if (/^[*-+] /.test(l)) {
                return ', ' + l.substring(2);
            }
            return l;
        }).join(' ')

        // 4. Strip Markdown symbols (Asterisks, Hashs for headers)
        .replace(/\*/g, '')
        .replace(/#/g, '')
        .replace(/__/g, '')
        
        // 5. Advanced Technical ID/IP Filtering (UUIDs, long hex, IPs)
        .replace(/\(ID: ?\d+\)/gi, '')
        .replace(/\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/[A-Z]+)?/gi, '') // IPs/Ports
        .replace(/\b[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\b/gi, '') // UUIDs
        .replace(/\([a-f0-9]{10,}\)/gi, '') // Long hex strings
        
        // 6. Replace remaining Parentheses with commas for natural pauses
        .replace(/\(/g, ', ')
        .replace(/\)/g, ', ')
        
        // 7. Handle Technical Identifiers (Underscores to spaces)
        .replace(/([a-z0-9])_([a-z0-9])/gi, '$1 $2')
        
        // 8. Expand weekday ranges
        .replace(/\bMo-So\b/gi, 'Montag bis Sonntag')
        .replace(/\bMo-Fr\b/gi, 'Montag bis Freitag')
        .replace(/\bSa-So\b/gi, 'Samstag bis Sonntag')
        
        // 9. Expand common German abbreviations
        .replace(/\bz\. ?B\.\b/gi, 'zum Beispiel')
        .replace(/\bbzw\.\b/gi, 'beziehungsweise')
        .replace(/\bca\.\b/gi, 'zirka')
        .replace(/\bu\. ?a\.\b/gi, 'unter anderem')
        .replace(/\busw\.\b/gi, 'und so weiter')
        .replace(/\bevtl\.\b/gi, 'eventuell')
        .replace(/\bsog\.\b/gi, 'sogenannte')
        .replace(/\bzzgl\.\b/gi, 'zuzüglich')
        .replace(/\bincl\.\b/gi, 'inklusive')
        .replace(/\bMwSt\.\b/gi, 'Mehrwertsteuer')
        
        // 10. Date Normalization (e.g., 03.10. -> dritter Oktober)
        // Note: We use a simple mapping for months
        .replace(/(\d{1,2})\.(01|1)\.?/g, '$1. Januar')
        .replace(/(\d{1,2})\.(02|2)\.?/g, '$1. Februar')
        .replace(/(\d{1,2})\.(03|3)\.?/g, '$1. März')
        .replace(/(\d{1,2})\.(04|4)\.?/g, '$1. April')
        .replace(/(\d{1,2})\.(05|5)\.?/g, '$1. Mai')
        .replace(/(\d{1,2})\.(06|6)\.?/g, '$1. Juni')
        .replace(/(\d{1,2})\.(07|7)\.?/g, '$1. Juli')
        .replace(/(\d{1,2})\.(08|8)\.?/g, '$1. August')
        .replace(/(\d{1,2})\.(09|9)\.?/g, '$1. September')
        .replace(/(\d{1,2})\.10\.?/g, '$1. Oktober')
        .replace(/(\d{1,2})\.11\.?/g, '$1. November')
        .replace(/(\d{1,2})\.12\.?/g, '$1. Dezember')

        // 11. Phonetic hints
        .replace(/\bBurger\b/g, 'Börger')
        .replace(/\bLevel\b/gi, 'Lävvel')
        
        // 12. Units & Symbols
        .replace(/\bkm\/h\b/gi, 'Kilometer pro Stunde')
        .replace(/\bEUR\b/g, 'Euro')
        .replace(/\bUSD\b/g, 'Dollar')
        .replace(/%/g, ' Prozent')
        .replace(/&/g, ' und ')
        
        // 13. Simplify URLs
        .replace(/https?:\/\/\S+/gi, 'Link zur Webseite')
        
        // 14. Final Cleanup: Resolve punctuation collisions and multiple spaces
        .replace(/\s+/g, ' ')
        .replace(/ ,/g, ',')
        .replace(/,,+/g, ',')
        .replace(/\. \./g, '.')
        .replace(/ ,/g, ',')
        .replace(/,\s*,/g, ',')
        .replace(/, \./g, '.')
        .trim();
}

/**
 * Generate audio from text using Microsoft Edge TTS (free).
 * Returns a Buffer containing the audio data (MP3).
 */
export async function generateAudio(text: string): Promise<Buffer> {
    try {
        const cleanText = normalizeTextForSpeech(text);

        // "de-DE-KatjaNeural" is a good natural German voice.
        const tts = new EdgeTTS(cleanText || "...", "de-DE-KatjaNeural");
        const result = await tts.synthesize();
        
        // result.audio is a Blob. In Node.js environment, we can get the ArrayBuffer.
        const arrayBuffer = await result.audio.arrayBuffer();
        return Buffer.from(arrayBuffer);
    } catch (error) {
        console.error("❌ TTS Error:", error);
        throw error;
    }
}
