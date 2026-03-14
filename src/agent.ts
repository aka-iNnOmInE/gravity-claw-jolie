import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import { chat, type Message } from "./llm.js";
import { buildSystemPrompt } from "./prompt.js";
import { getAllTools, executeTool } from "./tools/index.js";
import { searchMemories } from "./vector_store.js";
import { getSystemStatusReport } from "./status_info.js";
import { getSystemHelpText } from "./help_info.js";
import { modelsManager } from "./models_manager.js";

// ─── Conversation History ───────────────────────────────────────────────────

/** In-memory conversation history per chat. Keyed by Telegram chat ID. */
const conversations = new Map<number, Message[]>();

const MAX_HISTORY_LENGTH = 50; // keep last N messages to avoid token overflow

function getHistory(chatId: number): Message[] {
    if (!conversations.has(chatId)) {
        conversations.set(chatId, []);
    }
    return conversations.get(chatId)!;
}

export interface AgentResponse {
    text: string;
    modelId: string;
    speech?: string; // Polite spoken version
}

export interface ImageInfo {
    data: string; // base64
    mimeType: string;
}

function trimHistory(history: Message[]): void {
    while (history.length > MAX_HISTORY_LENGTH) {
        history.shift();
    }
}

// ─── Agent Loop ─────────────────────────────────────────────────────────────

/**
 * Run the agentic loop for a user message.
 *
 * Flow:
 *   1. Append user message to history
 *   2. Retrieve relevant memories from vector DB
 *   3. Call LLM with tools + memory context
 *   4. If LLM returns tool_use → execute tool → append result → loop
 *   5. If LLM returns end_turn → return final text
 *   6. Safety: max iterations limit
 */
export async function runAgent(
    chatId: number,
    userMessage: string,
    imageInfo?: ImageInfo
): Promise<AgentResponse> {
    const history = getHistory(chatId);
    let systemPrompt = buildSystemPrompt();
    
    // 🧠 Context for Reading Aloud
    systemPrompt += `\n- Wenn der User "Lies vor" oder "Ja" als Antwort auf einen Statusbericht oder eine Hilfe-Ansicht sagt, lies den Bericht (der in der Historie steht) zusammenfassend vor.
- WICHTIG: Überspringe beim Vorlesen technische Details wie IDs in Klammern, Hash-Werte oder lange Pfade. Lies nur die menschenlesbaren Informationen vor.
- FREUNDLICHE PRÄZISION: Antworte präzise und auf den Punkt, aber immer in einem vollständigen, freundlichen Satz. Wenn der User nach einer "Adresse" fragt, nenne die Adresse eingebettet in eine nette Formulierung (z.B. 'Hier ist die gewünschte Adresse: ...'). Gib jedoch weiterhin keine ungefragten Zusatzinfos wie Öffnungszeiten oder Menüdetails, es sei denn, es ist für die direkte Beantwortung der Frage zwingend erforderlich.`;
    
    const relevantMemories = await searchMemories(userMessage, 10);
    const tools = getAllTools();
    
    // Choose model based on whether we have an image
    const initialModel = modelsManager.getBestModel(new Set(), !!imageInfo);

    // ── Immediate Technical Commands ─────────────────────────────────────
    const normalized = userMessage.trim().toLowerCase().replace(/[.,!?]/g, "");
    if (normalized.includes("status")) {
        const report = await getSystemStatusReport(true);
        history.push({ role: "assistant", content: report.text });
        return { text: report.text, speech: report.speech, modelId: "internal/system-report" };
    }
    if (normalized.includes("help")) {
        const report = getSystemHelpText();
        history.push({ role: "assistant", content: report.text });
        return { text: report.text, speech: report.speech, modelId: "internal/help-info" };
    }

    // ── Semantic Memory Retrieval ────────────────────────────────────────
    try {
        const relevantMemories = await searchMemories(userMessage, 10);
        if (relevantMemories.length > 0) {
            const memoryBlock = relevantMemories
                .map(m => `- [${m.section}] ${m.text} (relevance: ${(m.score * 100).toFixed(0)}%)`)
                .join("\n");
            systemPrompt += `\n\n---\n\n## Relevant Memories (from vector search)\n${memoryBlock}`;
            console.log(`  🧠 Found ${relevantMemories.length} relevant memories for: "${userMessage.slice(0, 50)}..."`);
        }
    } catch (err: any) {
        console.warn(`  ⚠️ Memory search failed (continuing without): ${err.message}`);
    }

    // Add user message to history
    if (imageInfo) {
        history.push({ 
            role: "user", 
            content: [
                { type: "text", text: userMessage },
                {
                    type: "image",
                    source: {
                        type: "base64",
                        media_type: imageInfo.mimeType,
                        data: imageInfo.data
                    }
                }
            ] 
        });
    } else {
        history.push({ role: "user", content: userMessage });
    }

    let iterations = 0;
    let lastUsedModel = "";

    while (iterations < config.maxAgentIterations) {
        iterations++;
        const currentModel = iterations === 1 ? initialModel : modelsManager.getBestModel(new Set(), !!imageInfo);
        console.log(`  ⚙️  Agent iteration ${iterations}/${config.maxAgentIterations} (Model: ${currentModel})`);

        const response = await chat(history, systemPrompt, tools, currentModel);

        lastUsedModel = response.modelId;

        // Log usage
        console.log(
            `  📊 Tokens: ${response.usage.inputTokens} in, ${response.usage.outputTokens} out`
        );

        // 🧹 Memory Optimization: Purge image data from history immediately after sending to LLM
        for (const msg of history) {
            if (Array.isArray(msg.content)) {
                for (const block of msg.content) {
                    if ((block as any).type === "image" && (block as any).source?.data && !(block as any).source.data.startsWith("[IMAGE")) {
                        const size = Math.round((block as any).source.data.length * 0.75 / 1024);
                        (block as any).source.data = `[IMAGE_DATA_REMOVED_FOR_HISTORY_${size}KB]`;
                        console.log(`  🧹 Purged ${size}KB image data from history.`);
                    }
                }
            }
        }

        // Add assistant response to history
        history.push({ role: "assistant", content: response.content });

        // Check if the assistant wants to use tools
        const toolUseBlocks = response.content.filter(
            (block): block is Anthropic.ToolUseBlock => block.type === "tool_use"
        );

        // No tool calls → we're done
        if (toolUseBlocks.length === 0 || response.stopReason === "end_turn") {
            return finalizeAgentResponse(history, extractText(response.content), lastUsedModel);
        }

        // Execute each tool and build tool result messages
        const toolResults: Anthropic.ToolResultBlockParam[] = [];

        for (const toolUse of toolUseBlocks) {
            console.log(`  🔧 Tool call: ${toolUse.name}(${JSON.stringify(toolUse.input)})`);

            try {
                const result = await executeTool(
                    toolUse.name,
                    toolUse.input as Record<string, unknown>
                );
                console.log(`  ✅ Tool result: ${result.slice(0, 200)}`);
                toolResults.push({
                    type: "tool_result",
                    tool_use_id: toolUse.id,
                    content: result,
                });
            } catch (error) {
                const errMsg =
                    error instanceof Error ? error.message : "Unknown tool error";
                console.error(`  ❌ Tool error: ${errMsg}`);
                toolResults.push({
                    type: "tool_result",
                    tool_use_id: toolUse.id,
                    content: `Error: ${errMsg}`,
                    is_error: true,
                });
            }
        }

        // Add tool results as a user message (Claude's API convention)
        history.push({ role: "user", content: toolResults });
    }

    // Safety limit reached
    console.warn(
        `  ⚠️  Agent hit max iterations (${config.maxAgentIterations}). This is likely a tool loop.`
    );
    trimHistory(history);

    // Try to extract any text from the last response
    const lastMsg = history[history.length - 1];
    if (lastMsg?.role === "assistant" && Array.isArray(lastMsg.content)) {
        const text = extractText(lastMsg.content as Anthropic.ContentBlock[]);
        if (text) return { text: text + "\n\n(Hinweis: Ich habe mein internes Limit für Arbeitsschritte erreicht und musste die Verarbeitung hier abbrechen.)", modelId: lastUsedModel };
    }

    // Trim history to stay within context window
    trimHistory(history);

    return {
        text: "Entschuldige, ich bin in eine Verarbeitungsschleife geraten (Max-Iterations erreicht). Das passiert meistens bei sehr großen Datenmengen oder unklaren Aufgaben. Bitte versuche die Anfrage in kleinere Schritte aufzuteilen.",
        modelId: lastUsedModel
    };
}

/** 
 * Clean up the final response before returning it to the user.
 * We also use this time to purge any remaining image data from the latest response in history.
 */
function finalizeAgentResponse(history: Message[], text: string, modelId: string): AgentResponse {
    // Purge image data from all history messages before finishing
    for (const msg of history) {
        if (Array.isArray(msg.content)) {
            for (const block of msg.content) {
                if ((block as any).type === "image" && (block as any).source?.data && !(block as any).source.data.startsWith("[IMAGE")) {
                    const size = Math.round((block as any).source.data.length * 0.75 / 1024);
                    (block as any).source.data = `[IMAGE_DATA_REMOVED_FOR_HISTORY_${size}KB]`;
                }
            }
        }
    }
    
    trimHistory(history);
    return { text, modelId };
}

/** Extract text from Claude content blocks */
function extractText(content: Anthropic.ContentBlock[]): string {
    return content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim();
}
