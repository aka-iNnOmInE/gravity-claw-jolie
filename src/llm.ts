import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import type { Tool } from "./tools/index.js";
import { EdgeTTS } from "edge-tts-universal";
import { modelsManager } from "./models_manager.js";

// ─── OpenRouter Client (Anthropic-compatible) ──────────────────────────────

const anthropic = new Anthropic({
    apiKey: config.openRouterApiKey,
    baseURL: "https://openrouter.ai/api",
});

export type MessageRole = "user" | "assistant";

export interface Message {
    role: MessageRole;
    content: string | Anthropic.ContentBlock[] | any[];
}

export interface LLMResponse {
    content: Anthropic.ContentBlock[];
    stopReason: string | null;
    usage: { inputTokens: number; outputTokens: number };
    modelId: string;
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

            for (const block of msg.content) {
                const b = block as any;
                if (b.type === "text") {
                    textOutput += (textOutput ? "\n" : "") + b.text;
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

            if (msg.role === "user") {
                // OpenAI 'user' message can't have 'tool_calls'.
                // If there were tool_results here (which Anthropic puts in 'user' role), 
                // we push them as individual 'tool' role messages.
                if (toolResults.length > 0) {
                    openAiMessages.push(...toolResults);
                }
                
                // If there's ALSO text in this turn, it follows the tool results.
                if (textOutput) {
                    openAiMessages.push({ role: "user", content: textOutput });
                }
            } else if (msg.role === "assistant") {
                const assistantMsg: any = { role: "assistant" };
                if (textOutput) assistantMsg.content = textOutput;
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

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${config.openRouterApiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const errorData = await res.json();
        const error = new Error(`OpenRouter error: ${JSON.stringify(errorData)}`);
        (error as any).status = res.status;
        throw error;
    }

    const data: any = await res.json();
    
    if (!data.choices || data.choices.length === 0) {
        throw new Error(`OpenRouter returned no choices. Response: ${JSON.stringify(data)}`);
    }

    const choice = data.choices[0];

    // Map OpenAI response back to Anthropic-compatible format used by the agent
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
        stopReason: choice.finish_reason === "tool_calls" ? "tool_use" : choice.finish_reason,
        usage: {
            inputTokens: data.usage.prompt_tokens,
            outputTokens: data.usage.completion_tokens,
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
    triedModels: Set<string> = new Set()
): Promise<LLMResponse> {
    const activeModel = modelId || modelsManager.getBestModel(triedModels);
    triedModels.add(activeModel);

    try {
        // If it's an Anthropic model, use the official SDK for best tool support
        if (activeModel.startsWith("anthropic/")) {
            return await chatAnthropic(messages, systemPrompt, tools, activeModel);
        }

        // Otherwise use the standard OpenAI-compatible fetch (covers Google, Meta, Stepfun, etc.)
        return await chatOpenAI(messages, systemPrompt, tools, activeModel);
    } catch (error: any) {
        const status = error.status;
        const isRetryable = status === 429 || status === 500 || status === 503;

        if (isRetryable) {
            console.warn(`  ⚠️  Model ${activeModel} failed with status ${status}. Attempting fallback...`);
            modelsManager.markAsFailed(activeModel);

            const nextModel = modelsManager.getBestModel(triedModels);
            if (nextModel && !triedModels.has(nextModel)) {
                console.log(`  🔄 Retrying with fallback model: ${nextModel}`);
                return await chat(messages, systemPrompt, tools, nextModel, triedModels);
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
    formData.append("prompt", "Dies ist ein Diktat auf Österreichisch. Bitte exakt transkribieren. Mögliche englische IT-Begriffe: fallback, token, status, tool, bot, server, API, debug.");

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
        
        // 2. Strip Markdown symbols (Asterisks, Hashs for headers)
        .replace(/\*/g, '')
        .replace(/#/g, '')
        .replace(/__/g, '')
        
        // 3. Strip Technical noise in Parentheses (IDs, IPs, etc.) BEFORE converting them to commas
        .replace(/\(ID: ?\d+\)/gi, '')
        .replace(/\(\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/[A-Z]+)?\)/gi, '') // IPs/Ports
        .replace(/\([a-f0-9]{10,}\)/gi, '') // Long hex strings
        
        // 4. Replace remaining Parentheses with commas for natural pauses
        .replace(/\(/g, ', ')
        .replace(/\)/g, ', ')
        
        // 4. Expand common German abbreviations
        .replace(/\bz\. ?B\.\b/gi, 'zum Beispiel')
        .replace(/\bbzw\.\b/gi, 'beziehungsweise')
        .replace(/\bca\.\b/gi, 'zirka')
        .replace(/\bu\. ?a\.\b/gi, 'unter anderem')
        .replace(/\busw\.\b/gi, 'und so weiter')
        .replace(/\bevtl\.\b/gi, 'eventuell')
        .replace(/\bsog\.\b/gi, 'sogenannte')
        .replace(/\bzzgl\.\b/gi, 'zuzüglich')
        .replace(/\bincl\.\b/gi, 'inklusive')
        
        // 5. Units & Symbols
        .replace(/\bkm\/h\b/gi, 'Kilometer pro Stunde')
        .replace(/\bEUR\b/g, 'Euro')
        .replace(/\bUSD\b/g, 'Dollar')
        .replace(/%/g, ' Prozent')
        .replace(/&/g, ' und ')
        
        // 6. Simplify URLs (prevents reading "h t t p s doppeltpunkt slash slash...")
        .replace(/https?:\/\/\S+/gi, 'Link zur Webseite')
        
        // 7. Cleanup multiple spaces/commas
        .replace(/ ,/g, ',')
        .replace(/,,+/g, ',')
        .replace(/\s\s+/g, ' ')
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
