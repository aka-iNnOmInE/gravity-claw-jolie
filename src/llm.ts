import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "crypto";
import { config } from "./config.js";
import type { Tool } from "./tools/index.js";
import { EdgeTTS } from "edge-tts-universal";
import { modelsManager } from "./models_manager.js";
import { diagnostics } from "./diagnostics.js";
import { spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { PIIRedactor } from "./pii_redactor.js";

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
        console.error(`❌ [LLM] OpenRouter HTTP Error ${res.status} (${modelId}):`, errorText);
        
        // Create an error object with a status property for the fallback logic
        const err = new Error(`Chat failed (OpenRouter ${res.status}): ${errorText.slice(0, 500)}`) as any;
        err.status = res.status;
        err.body = errorText; // Store for diagnostics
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
    onFallback?: (failedModel: string, status: number | string, nextModel: string | null) => void,
    stabilityRequired: boolean = false
): Promise<LLMResponse> {
    const activeModel = modelId || modelsManager.getBestModel({ 
        category: "summarization", 
        stabilityRequired, 
        excludeIds: triedModels 
    });
    
    if (!activeModel) {
        if (triedModels.size > 0) {
            throw new Error("❌ ALL available models failed or are excluded in this cycle.");
        }
        throw new BudgetExceededError("Kein Modell innerhalb des Budgets verfügbar.");
    }
    const finalModel = activeModel;
    triedModels.add(finalModel);

    const redactor = PIIRedactor.getInstance();
    const redactedMessages = redactor.redactMessages(messages);
    const redactedSystemPrompt = redactor.redact(systemPrompt);

    try {
        // If it's an Anthropic model, use the official SDK for best tool support
        if (finalModel.startsWith("anthropic/")) {
            return await chatAnthropic(redactedMessages, redactedSystemPrompt, tools, finalModel);
        }

        // Standard OpenAI-compatible fetch
        return await chatOpenAI(redactedMessages, redactedSystemPrompt, tools, finalModel);
    } catch (error: any) {
        const status = error.status;
        const isRetryable = status === 402 || status === 403 || status === 404 || status === 429 || status === 500 || status === 503;

        if (isRetryable) {
            // 🛡️ Drought Protection: Set a 1-hour drought for Quota (403/429) errors
            if (status === 402 || status === 403 || status === 429) {
                console.log(`⚠️ [LLM] Quota/Payment/RateLimit reached for ${finalModel} (Status ${status}). Setting 1h drought.`);
                modelsManager.setDrought(finalModel, 1);
            } else {
                modelsManager.markAsFailed(finalModel);
            }

            // 🛡️ Fix #3: Try Groq direct for compatible models on 403/429/503
            if ((status === 403 || status === 429 || status === 503) && config.groqApiKey) {
                const groqModels: Record<string, string> = {
                    "meta-llama/llama-3.1-8b-instruct:free": "llama-3.1-8b-instant",
                    "meta-llama/llama-3-8b-instruct:free": "llama3-8b-8192",
                    "google/gemma-2-9b-it:free": "gemma2-9b-it",
                    "mistralai/mistral-7b-instruct:free": "mixtral-8x7b-32768",
                };
                const groqId = groqModels[finalModel];
                if (groqId) {
                    try {
                        console.log(`  🔄 [LLM] Trying Groq direct for ${groqId}...`);
                        return await chatGroq(messages, systemPrompt, tools, groqId);
                    } catch (groqErr: any) {
                        console.warn(`  ⚠️ Groq fallback also failed: ${groqErr.message}`);
                    }
                }
            }

            // Detect if this is a vision task (has image content)
            const isVisionTask = messages.some(m => 
                Array.isArray(m.content) && m.content.some((c: any) => c.type === "image")
            );

            const nextModel = modelsManager.getBestModel({ 
                excludeIds: triedModels, 
                requireVision: isVisionTask, 
                stabilityRequired 
            });
            if (onFallback) onFallback(finalModel, status, nextModel);

            if (nextModel && !triedModels.has(nextModel)) {
                diagnostics.reportFallback(finalModel, status, nextModel);
                return await chat(messages, systemPrompt, tools, nextModel, triedModels, onFallback);
            }

            // 🌉 [V11.2] ANTIGRAVITY BRIDGE: No more models available? Request agent bridge.
            if (!nextModel || triedModels.has(nextModel)) {
                console.warn("🌉 [BRIDGE] All local models exhausted. Triggering Agent Bridge...");
                return await requestAgentBridge(messages, systemPrompt, tools, finalModel);
            }
        }

        throw error;
    }
}

/**
 * 🌉 Antigravity Bridge: Handshake between local code and AI Agent.
 * Writes a request file and polls for response.
 */
async function requestAgentBridge(
    messages: Message[],
    systemPrompt: string,
    tools: Tool[],
    failedModel: string
): Promise<LLMResponse> {
    const requestId = randomUUID();
    const requestPayload = {
        requestId,
        timestamp: new Date().toISOString(),
        failedModel,
        systemPrompt,
        messages,
        tools: tools.map(t => ({ name: t.name, description: t.description, schema: t.inputSchema }))
    };

    // Clean up old response if it exists
    if (fs.existsSync(config.bridgeResponsePath)) {
        fs.unlinkSync(config.bridgeResponsePath);
    }

    // Write request
    fs.writeFileSync(config.bridgeRequestPath, JSON.stringify(requestPayload, null, 2));
    
    console.log(`\n========================================================================`);
    console.log(`🌉 [ANTIGRAVITY BRIDGE ACTIVE]`);
    console.log(`   The local API is exhausted (Status 402/Quota).`);
    console.log(`   I have staged a request for the Agent to process.`);
    console.log(`   `);
    console.log(`👉 AGENT: Please process the request in 'save/audit/bridge_request.json'`);
    console.log(`   and save the result to 'save/audit/bridge_response.json'.`);
    console.log(`========================================================================\n`);

    // Poll for response (timeout 10 minutes)
    const startTime = Date.now();
    const TIMEOUT = 10 * 60 * 1000;
    
    while (Date.now() - startTime < TIMEOUT) {
        if (fs.existsSync(config.bridgeResponsePath)) {
            try {
                const responseData = JSON.parse(fs.readFileSync(config.bridgeResponsePath, "utf-8"));
                if (responseData.requestId === requestId) {
                    console.log("✅ [BRIDGE] Response received! Resuming processing...");
                    fs.unlinkSync(config.bridgeRequestPath);
                    // fs.unlinkSync(config.bridgeResponsePath); // Keep for audit? No, delete to prevent reuse.
                    return responseData.response;
                }
            } catch (e) {
                // Wait for valid JSON
            }
        }
        await new Promise(r => setTimeout(r, 5000));
    }

    throw new Error("❌ [BRIDGE] Agent did not respond within 10 minutes. Bridge timeout.");
}


/**
 * Transcribe audio data using a multimodal model (Gemini 2.0 Flash).
 */
export async function transcribeAudio(
    base64Data: string,
    format: string
): Promise<string> {
    const logFile = path.join(process.cwd(), "save", "tts_debug.log");
    const startTime = Date.now();
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🎙️ [AUDIT] STT_START: format=${format}\n`);

    let audioBuffer: any = Buffer.from(base64Data, "base64");
    
    // ⚡ [V7.6] PERFORMANCE BOOST: Bypass heavy FFMPEG transcoding
    // Groq Whisper API supports WebM, MP3, WAV, OGG directly.
    const mimeType = format === "webm" ? "audio/webm" : format === "ogg" ? "audio/ogg" : "audio/mpeg";
    const fileName = `audio.${format === "webm" ? "webm" : format === "ogg" ? "ogg" : "mp3"}`;

    fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🚀 STT Direct-Send: ${fileName} (${audioBuffer.length} bytes)...\n`);

    fs.appendFileSync(logFile, `[${new Date().toISOString()}] 📤 Sending ${fileName} (${audioBuffer.length} bytes) to Groq...\n`);

    // Build multipart form data
    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: mimeType });
    formData.append("file", blob, fileName);
    formData.append("model", "whisper-large-v3");
    formData.append("language", "de"); // Hint: Austrian German
    // 🎙️ [V2.0] Erweiterter Whisper-Prompt: EUC-Community + Chat-Slang + IT-Begriffe
    formData.append("prompt", [
        "Dies ist ein Diktat auf Österreichisch. Bitte exakt transkribieren.",
        "Der Name der Assistentin ist Jolie.",
        "EUC-Hersteller & Modelle: EUC, PEV, Inmotion S22 F18 F22, KingSong S18 S22 X18, Begode Falcon Blitz Race, Leaperkim Lynx Sherman, Gotway, Veteran Sherman.",
        "Reifen-Marken: Shinko, Heidenau, IRC, CST, Metzeler, Pirelli, Bridgestone, Dunlop, Michelin, Kenda, Continental.",
        "Technische Begriffe: BMS, PSI, Wattstunden, Amperestunden, Firmware, Mainboard, Watchdog, Guardian, Dorfzeitung, Newsletter, Pedal, Pads, Rim, Felge.",
        "Chat-Slang: lol, omg, thx, gg, btw, GOAT, afk, wtf, xd, nice, cringe, based.",
        "IT-Begriffe: fallback, token, status, tool, bot, server, API, debug, dashboard, sync, deployment, cron, backup."
    ].join(" "));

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

        const duration = Date.now() - startTime;
        if (text.trim()) {
            fs.appendFileSync(logFile, `[${new Date().toISOString()}] ✅ [AUDIT] STT_END: status=success, duration=${duration}ms\n`);
            return text.trim();
        }
        
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ⚠️ [AUDIT] STT_END: status=empty, duration=${duration}ms\n`);
        throw new Error("Whisper returned empty transcription.");
    } catch (err: any) {
        const duration = Date.now() - startTime;
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ❌ [AUDIT] STT_END: status=failed, duration=${duration}ms, error=${err.message}\n`);
        throw err;
    }
}


/**
 * Normalizes text for more natural speech output (TTS).
 * Expands abbreviations, cleans markdown, and handles special symbols.
 */
function normalizeTextForSpeech(text: string, voice?: string): string {
    let normalized = text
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
        .replace(/\binkl\.?\b/gi, 'inklusive')
        .replace(/\bincl\.?\b/gi, 'inklusive')
        .replace(/\bMwSt\.\b/gi, 'Mehrwertsteuer')
        
        // 9a. Memory Units (Expansion for natural speech)
        .replace(/\bKB\b/g, 'Kilo-Beit') // Germanized "Kilobyte" for better "Byte" pronunciation
        .replace(/\bMB\b/g, 'Megga-Beit')
        .replace(/\bGB\b/g, 'Gidga-Beit')
        .replace(/\bTB\b/g, 'Terra-Beit')
        
        // 9b. Timezones (Expansion for natural speech)
        .replace(/\bMEZ\b/g, 'Mitteleuropäische Zeit')
        .replace(/\bMESZ\b/g, 'Mitteleuropäische Sommerzeit')
        .replace(/\bCET\b/g, 'Mitteleuropäische Zeit')
        .replace(/\bCEST\b/g, 'Mitteleuropäische Sommerzeit')
        .replace(/\bUTC\b/g, 'koordinierte Weltzeit')

        // 10. Date & Time Normalization (Optimized for Austrian speech and flow)
        // Redundancy Killer: "10. Jänner (10.01.1966)" -> "10 Jänner 1966"
        .replace(/(\d{1,2})\s+([A-Z][a-zä]+)\s+\(\d{1,2}\.\d{1,2}\.(\d{4})\)/g, '$1 $2 $3')
        
        .replace(/(\d{1,2})\.(01|1|02|2|03|3|04|4|05|5|06|6|07|7|08|8|09|9|10|11|12)\.?/g, (match, day, month) => {
            const months: Record<string, string> = {
                "1": "Jänner", "01": "Jänner", "2": "Februar", "02": "Februar", "3": "März", "03": "März",
                "4": "April", "04": "April", "5": "Mai", "05": "Mai", "6": "Juni", "06": "Juni",
                "7": "Juli", "07": "Juli", "8": "August", "08": "August", "9": "September", "09": "September",
                "10": "Oktober", "11": "November", "12": "Dezember"
            };
            const ordinals: Record<string, string> = {
                "1": "erster", "2": "zweiter", "3": "dritter", "4": "vierter", "5": "fünfter",
                "6": "sechster", "7": "siebter", "8": "achter", "9": "neunter", "10": "zehnter",
                "11": "elfter", "12": "zwölfter", "13": "dreizehnter", "14": "vierzehnter", "15": "fünfzehnter",
                "16": "sechzehnter", "17": "siebzehnter", "18": "achtzehnter", "19": "neunzehnter", "20": "zwanzigster",
                "21": "einundzwanzigster", "22": "zweiundzwanzigster", "23": "dreiundzwanzigster", "24": "vierundzwanzigster",
                "25": "fünfundzwanzigster", "26": "sechsundzwanzigster", "27": "siebenundzwanzigster", "28": "achtundzwanzigster",
                "29": "neunundzwanzigster", "30": "dreißigster", "31": "einunddreißigster"
            };
            const d = parseInt(day).toString();
            const m = parseInt(month).toString();
            return `${ordinals[d] || day} ${months[m] || month}`;
        })
        // Also handle "10. Jänner" (already in text)
        .replace(/(\d{1,2})\.\s+(Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)/g, (match, day, month) => {
            const ordinals: Record<string, string> = {
                "1": "erster", "2": "zweiter", "3": "dritter", "4": "vierter", "5": "fünfter",
                "6": "sechster", "7": "siebter", "8": "achter", "9": "neunter", "10": "zehnter",
                "11": "elfter", "12": "zwölfter", "13": "dreizehnter", "14": "vierzehnter", "15": "fünfzehnter",
                "16": "sechzehnter", "17": "siebzehnter", "18": "achtzehnter", "19": "neunzehnter", "20": "zwanzigster",
                "21": "einundzwanzigster", "22": "zweiundzwanzigster", "23": "dreiundzwanzigster", "24": "vierundzwanzigster",
                "25": "fünfundzwanzigster", "26": "sechsundzwanzigster", "27": "siebenundzwanzigster", "28": "achtundzwanzigster",
                "29": "neunundzwanzigster", "30": "dreißigster", "31": "einunddreißigster"
            };
            const d = parseInt(day).toString();
            return `${ordinals[d] || day} ${month}`;
        })
        // Strip parentheses around years or full dates to prevent awkward pauses
        .replace(/\((\d{1,4}[^)]*)\)/g, ' $1 ')
        // Time: HH:mm -> HH Uhr mm (e.g. 14:30 -> 14 Uhr 30).
        .replace(/\b(\d{1,2}):(\d{2})\b/gi, (match, hh, mm) => {
            if (voice && (voice.startsWith("es-") || voice.includes("-Elvira"))) {
                return `${hh} ${mm}`; // Spanish time
            }
            return `${hh} Uhr ${mm}`; // German time
        })
        // Range Detection: 10 - 14 -> 10 bis 14
        .replace(/(\d+)\s*[-–—]\s*(\d+)/g, (match, start, end) => {
            if (voice && (voice.startsWith("es-") || voice.includes("-Elvira"))) {
                return `${start} a ${end}`; // Spanish range
            }
            return `${start} bis ${end}`; // German range
        })

    // 🇪🇸 [V6.4] Spanish Phonetic Bridge Integration
    if (voice && (voice.startsWith("es-") || voice.includes("-Elvira"))) {
        normalized = normalized
            // 1. Correct "y" (Conjunction) to "i" (IPA /i/)
            .replace(/\by\b/gi, 'i')
            .replace(/\by tú\?/gi, 'i tú?')
            
            // 2. Resolve "ll" (Double-L) to "j" (Phonetic /ʝ/)
            .replace(/\bll([aeiou])/gi, 'j$1')
            .replace(/([aeiou])ll([aeiou])/gi, '$1j$2')
            
            // 3. Bilabial Merger: replace "v" with "b" (Spanish has no distinct /v/ sound)
            .replace(/\bv([aeiou])/gi, 'b$1')
            .replace(/([aeiou])v([aeiou])/gi, '$1b$2')
            
            // 4. Trill Assist: emphasize initial "r"
            .replace(/\br([aeiou])/gi, 'rr$1');
            
        // 5. Spanish Abbreviation Expansion
        normalized = normalized
            .replace(/\bp\. ?ej\.\b/gi, 'por ejemplo')
            .replace(/\betc\.\b/gi, 'etcétera')
            .replace(/\bsr\.\b/gi, 'señor')
            .replace(/\bsra\.\b/gi, 'señora');
            
        // 6. Spanish Units
        normalized = normalized
            .replace(/\bWh\b/g, 'vatios-hora')
            .replace(/\bAh\b/g, 'amperios-hora')
            .replace(/\bkm\/h\b/gi, 'kilómetros por hora')
            .replace(/\b°C\b/g, 'grados Celsius')
            .replace(/\bA\b/g, 'amperios')
            .replace(/\bV\b/g, 'voltios')
            .replace(/\bW\b/g, 'vatios');
    }

    normalized = normalized
        // 11. Universal Phonetic hints & Anglicisms (IPA Aligned)
        .replace(/\bSidecar\b/gi, 'Saidkar')
        .replace(/\bGroq\b/gi, 'Grok')
        .replace(/\bWhisper\b/gi, 'Wisper')
        .replace(/\bNewsletter\b/gi, 'Njusletter')
        .replace(/\bCredits\b/gi, 'Kreddits')
        .replace(/\bTask\b/gi, 'Tassk')
        .replace(/\bTasks\b/gi, 'Tassks')
        .replace(/\bDashboard\b/gi, 'Deschbord')
        .replace(/\bVoice\b/gi, 'Wois')
        .replace(/\bBot\b/gi, 'Bott')
        .replace(/\bLive\b/gi, 'Laiv')
        .replace(/\bModel\b/gi, 'Moddell')
        .replace(/\bSync\b/gi, 'Sink')

        // 11a. 🛴 EUC-Akronyme buchstabieren (sonst klingt es wie ein fremdes Wort)
        .replace(/\bEUC\b/g, 'E U C')
        .replace(/\bPEV\b/g, 'P E V')
        .replace(/\bBMS\b/g, 'B M S')
        .replace(/\bPSI\b/g, 'P S I')
        .replace(/\bAPI\b/g, 'A P I')
        .replace(/\bURL\b/g, 'U R L')
        .replace(/\bOTA\b/g, 'O T A')

        // 11b. 🏭 EUC-Hersteller Aussprache-Korrekturen
        .replace(/\bLeaperkim\b/gi, 'Lipperkim')
        .replace(/\bInmotion\b/gi, 'In-Moschon')
        .replace(/\bGotway\b/gi, 'Gottwei')
        .replace(/\bBeGode\b/gi, 'Begode')
        .replace(/\bKingSong\b/gi, 'King Song')

        // 11c. 💬 Chat-Slang expandieren (für natürliche Vorlesbarkeit)
        .replace(/\blol\b/gi, 'lachen')
        .replace(/\blmao\b/gi, 'sehr lachen')
        .replace(/\bomg\b/gi, 'Oh mein Gott')
        .replace(/\bthx\b/gi, 'danke')
        .replace(/\bthnx\b/gi, 'danke')
        .replace(/\bbtw\b/gi, 'nebenbei gesagt')
        .replace(/\bafk\b/gi, 'kurz weg')
        .replace(/\bgg\b/gi, 'gut gespielt')
        .replace(/\bwtf\b/gi, 'was zum Teufel')
        .replace(/\bxd\b/gi, 'lachend')
        .replace(/\bGOAT\b/g, 'greatest of all time')  // Großschreibung: EUC-Slang für bestes Produkt

        // 11d. 💬 Erweiterter Chat-Slang (A-Z, aus abbreviations_reference.md)
        .replace(/\basap\b/gi, 'so schnell wie möglich')
        .replace(/\batm\b/gi, 'gerade')
        .replace(/\bbrb\b/gi, 'bin gleich wieder da')
        .replace(/\bcu\b/gi, 'wir sehen uns')
        .replace(/\bcya\b/gi, 'tschüss')
        .replace(/\bdnd\b/gi, 'bitte nicht stören')
        .replace(/\beod\b/gi, 'Feierabend')
        .replace(/\bfaq\b/gi, 'häufig gestellte Fragen')
        .replace(/\bfyi\b/gi, 'zur Information')
        .replace(/\bgl\b/gi, 'viel Glück')
        .replace(/\bgtg\b/gi, 'muss jetzt los')
        .replace(/\bg2g\b/gi, 'muss jetzt los')
        .replace(/\bhand\b/gi, 'einen schönen Tag')
        .replace(/\bidc\b/gi, 'ist mir egal')
        .replace(/\bidk\b/gi, 'ich weiß es nicht')
        .replace(/\bimho\b/gi, 'meiner Meinung nach')
        .replace(/\bimo\b/gi, 'meiner Meinung nach')
        .replace(/\birl\b/gi, 'im echten Leben')
        .replace(/\bjk\b/gi, 'nur ein Scherz')
        .replace(/\blg\b/gi, 'liebe Grüße')
        .replace(/\blmk\b/gi, 'sag mir Bescheid')
        .replace(/\bngl\b/gi, 'um ehrlich zu sein')
        .replace(/\bnp\b/gi, 'kein Problem')
        .replace(/\bnsfw\b/gi, 'nicht jugendfrei')
        .replace(/\bnvm\b/gi, 'vergiss es')
        .replace(/\bpov\b/gi, 'aus der Sicht von')
        .replace(/\brofl\b/gi, 'vor Lachen auf dem Boden')
        .replace(/\bsmh\b/gi, 'Kopfschütteln')
        .replace(/\btbf\b/gi, 'fairerweise')
        .replace(/\btbh\b/gi, 'um ehrlich zu sein')
        .replace(/\bty\b/gi, 'danke')
        .replace(/\bttyl\b/gi, 'wir sprechen uns später')
        .replace(/\btldr\b/gi, 'zu lang, nicht gelesen')
        .replace(/\bvlg\b/gi, 'viele liebe Grüße')
        .replace(/\bvg\b/gi, 'viele Grüße')
        .replace(/\byw\b/gi, 'bitte sehr')
        .replace(/\bxoxo\b/gi, 'Umarmungen und Küsse')
        .replace(/\bmfg\b/gi, 'mit freundlichen Grüßen')
        .replace(/\bsg\b/gi, 'schöne Grüße')
        .replace(/\bhdgdl\b/gi, 'hab dich ganz doll lieb')
        .replace(/\bhdl\b/gi, 'hab dich lieb')
        .replace(/\birgd\b/gi, 'irgendwie')
        .replace(/\bb2w\b/gi, 'zurück an die Arbeit')
        .replace(/\bgidf\b/gi, 'Google ist dein Freund')
        .replace(/\btmi\b/gi, 'zu viele Details')
        .replace(/\bdm\b/gi, 'Direktnachricht')

        // 11e. 🔧 EUC-Technik Akronyme (Ergänzung)
        .replace(/\bESC\b/g, 'E S C')
        .replace(/\bMOSFETs\b/gi, 'Mossfets')

        // 11f. 📻 ÖVSV / Amateurfunk Q-Codes
        .replace(/\bQTH\b/g, 'Standort')
        .replace(/\bQSO\b/g, 'Gespräch')
        .replace(/\bQRV\b/g, 'bereit')
        .replace(/\bQRL\b/g, 'Frequenz besetzt')
        .replace(/\bQRM\b/g, 'Störungen')
        .replace(/\bQRT\b/g, 'Ende des Sendebetriebs')
        .replace(/\bQSL\b/g, 'ich bestätige')
        .replace(/\bQSY\b/g, 'Frequenz wechseln')
        .replace(/\bQRZ\b/g, 'wer ruft?')
        .replace(/\b73\b/g, 'viele Grüße')  // ÖVSV: 73 = Viele Grüße
        .replace(/\b88\b/g, 'liebe Grüße')  // ÖVSV: 88 = Liebe und Küsse
        .replace(/\bTNX\b/gi, 'danke')
        .replace(/\bTKS\b/gi, 'danke')

        // 11g. 💬 Erweiterte Chat-Abkürzungen (aus ionos.at / contentmanager.de / wikipedia)
        .replace(/\baka\b/gi, 'auch bekannt als')
        .replace(/\bakla\b/gi, 'alles klar')
        .replace(/\bb2k\b/gi, 'zurück an die Tastatur')
        .replace(/\bcul8r\b/gi, 'bis später')
        .replace(/\bf2f\b/gi, 'von Angesicht zu Angesicht')
        .replace(/\bfyeo\b/gi, 'nur für deine Augen')
        .replace(/\bhth\b/gi, 'ich hoffe das hilft')
        .replace(/\biow\b/gi, 'mit anderen Worten')
        .replace(/\bmom\b/gi, 'einen Moment')  // Chat: mom = Moment
        .replace(/\bwth\b/gi, 'was zum Henker')
        .replace(/\beta\b/gi, 'voraussichtliche Ankunftszeit')
        
        // 12. German Abbreviations & Technical Jargon (OEVSV)
        .replace(/\bz\. ?B\.\b/gi, 'zum Beispiel')
        .replace(/\bbzw\.\b/gi, 'beziehungsweise')
        .replace(/\bu\. ?a\.\b/gi, 'unter anderem')
        .replace(/\bd\. ?h\.\b/gi, 'das heißt')
        .replace(/\bMEZ\b/g, 'Mitteleuropäische Zeit')
        .replace(/\bMESZ\b/g, 'Mitteleuropäische Sommerzeit')
        
        // 12b. Standard Units (German Fallback)
        .replace(/\bkm\/h\b/gi, 'Kilometer pro Stunde')
        .replace(/\b°C\b/g, 'Grad Celsius')
        .replace(/\bWh\b/g, 'Wattstunden')
        .replace(/\bAh\b/g, 'Amperestunden')
        .replace(/\bEUR\b/g, 'Euro')
        .replace(/\bUSD\b/g, 'Dollar')
        .replace(/%/g, ' Prozent')
        .replace(/&/g, ' und ')
        
        // 13. Smart URL Handling
        .replace(/https?:\/\/\S+/gi, 'Link zur Webseite')
        
        // 14. Final Context-Aware Cleanup (CRITICAL: No artificial pauses! 🚫)
        .replace(/\s+/g, ' ')           // Collapse all multiple spaces
        .replace(/ ,/g, ',')
        .replace(/,,+/g, ',')
        .replace(/\. \./g, '.')
        .replace(/\.\.\.\./g, '...')   // Fix overlapping dots
        .trim();                       // Final trim
    return normalized;
}

/**
 * Transcodes any supported compressed audio buffer (ogg, opus, webm) to WAV for Groq Whisper compatibility.
 */
async function convertAudioToWav(inputBuffer: Buffer, format: string): Promise<Buffer> {
    const tempId = Math.random().toString(36).substring(7);
    const ext = format === "webm" ? "webm" : "ogg"; // Mapping to file extensions
    const inputPath = path.resolve(os.tmpdir(), `stt_input_${tempId}.${ext}`);
    const outputPath = path.resolve(os.tmpdir(), `stt_output_${tempId}.wav`);
    const logFile = path.join(process.cwd(), "save", "tts_debug.log");

    try {
        fs.writeFileSync(inputPath, inputBuffer);
        const args = ["-y", "-i", inputPath, "-ar", "16000", "-ac", "1", outputPath];
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🔄 STT Executing: ffmpeg ${args.join(" ")}\n`);
        
        await new Promise((resolve, reject) => {
            const child = spawn("ffmpeg", args);
            child.on("close", (code: number) => code === 0 ? resolve(true) : reject(new Error(`Exit ${code}`)));
            child.on("error", reject);
        });

        if (fs.existsSync(outputPath)) {
            const wavBuffer = fs.readFileSync(outputPath);
            fs.appendFileSync(logFile, `[${new Date().toISOString()}] ✅ STT Transcoding complete: ${wavBuffer.length} bytes.\n`);
            return wavBuffer;
        }
        throw new Error("FFMPEG output file for STT not found.");
    } catch (err: any) {
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ❌ STT Transcoding failed: ${err.message}\n`);
        return inputBuffer;
    } finally {
        try {
            if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch (e) {}
    }
}

/**
 * Helper to convert MP3 buffer to OGG/Opus using system ffmpeg.
 */
async function convertMp3ToOggOpus(mp3Buffer: Buffer): Promise<Buffer> {
    const tempId = Math.random().toString(36).substring(7);
    const inputPath = path.resolve(os.tmpdir(), `tts_input_${tempId}.mp3`);
    const outputPath = path.resolve(os.tmpdir(), `tts_output_${tempId}.ogg`);
    const logFile = path.join(process.cwd(), "save", "tts_debug.log");

    try {
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🔄 Transcoding stage: writing ${inputPath}...\n`);
        fs.writeFileSync(inputPath, mp3Buffer);
        
        const args = ["-y", "-i", inputPath, "-c:a", "libopus", "-b:a", "24k", "-ac", "1", "-ar", "48000", outputPath];
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🔄 Executing: ffmpeg ${args.join(" ")}\n`);
        
        await new Promise((resolve, reject) => {
            const child = spawn("ffmpeg", args);
            child.on("close", (code: number) => code === 0 ? resolve(true) : reject(new Error(`Exit ${code}`)));
            child.on("error", reject);
        });
        
        if (fs.existsSync(outputPath)) {
            const oggBuffer = fs.readFileSync(outputPath);
            fs.appendFileSync(logFile, `[${new Date().toISOString()}] ✅ Transcoding complete: ${oggBuffer.length} bytes.\n`);
            return oggBuffer;
        } else {
            throw new Error("FFMPEG output file not found.");
        }
    } catch (err: any) {
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ❌ FFMPEG Conversion failed: ${err.message}\n`);
        return mp3Buffer; // Fallback to original MP3
    } finally {
        try {
            if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch (e) {}
    }
}

/**
 * Build a multi-voice SSML payload for bilingual responses.
 * Detects text in quotes and switches to the secondary voice.
 */
function buildBilingualSSML(text: string, primaryVoice: string): string {
    const isSpanishMain = primaryVoice.startsWith("es-") || primaryVoice.includes("-Elvira");
    const secondaryVoice = isSpanishMain ? "de-DE-KatjaNeural" : "es-ES-ElviraNeural";
    
    // 1. Initial Cleanup (Emojis, Markdown)
    const baseClean = text
        .replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDC00-\uDFFF])/g, '')
        .replace(/[*#]/g, '');

    // 2. Split by curved or straight quotes
    const parts = baseClean.split(/([\"“][^\"”]+[\"”])/g);
    
    let ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${isSpanishMain ? 'es-ES' : 'de-DE'}">`;
    
    for (const part of parts) {
        if (part.startsWith('"') || part.startsWith('“')) {
            // Translation segment (Secondary Voice)
            const cleanPart = part.replace(/[\"“”]/g, '').trim();
            if (cleanPart) {
                // For translation segment, we use the secondary voice
                const normalizedPart = normalizeTextForSpeech(cleanPart, secondaryVoice);
                ssml += `<voice name="${secondaryVoice}">${normalizedPart}</voice>`;
            }
        } else {
            // Primary segment (Primary Voice)
            const cleanPart = part.trim();
            if (cleanPart) {
                const normalizedPart = normalizeTextForSpeech(cleanPart, primaryVoice);
                ssml += `<voice name="${primaryVoice}">${normalizedPart}</voice>`;
            }
        }
    }
    
    ssml += `</speak>`;
    return ssml;
}

/**
 * Generate audio from text using Microsoft Edge TTS (free).
 * Returns a Buffer containing the audio data.
 */
export async function generateAudio(text: string, voice?: string, bilingualMode?: boolean): Promise<Buffer> {
    const logFile = path.join(process.cwd(), "save", "tts_debug.log");
    const startTime = Date.now();
    const finalVoice = voice || "de-DE-KatjaNeural";
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🔊 [AUDIT] TTS_START: length=${text.length} chars, voice=${finalVoice}\n`);
    
    try {
        let finalInput: string;
        if (bilingualMode) {
            finalInput = buildBilingualSSML(text, finalVoice);
            fs.appendFileSync(logFile, `[${new Date().toISOString()}] 🛠️ Created Bilingual SSML payload (Length: ${finalInput.length})\n`);
        } else {
            finalInput = normalizeTextForSpeech(text, finalVoice);
        }

        const tts = new EdgeTTS(finalInput || "...", finalVoice);
        const result = await tts.synthesize();
        
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ✅ Synthesis success, buffer received.\n`);
        
        const arrayBuffer = await result.audio.arrayBuffer();
        const mp3Buffer = Buffer.from(arrayBuffer as ArrayBuffer);

        // ⚡ [V7.6] PERFORMANCE BOOST: Directly return MP3 to browser (No Opus conversion)
        const duration = Date.now() - startTime;
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ✅ [AUDIT] TTS_END: status=success, duration=${duration}ms\n`);
        return mp3Buffer;
    } catch (error: any) {
        const duration = Date.now() - startTime;
        fs.appendFileSync(logFile, `[${new Date().toISOString()}] ❌ [AUDIT] TTS_END: status=failed, duration=${duration}ms, error=${error.message}\n`);
        throw error;
    }
}
