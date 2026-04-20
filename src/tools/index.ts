// ─── Tool Registry ──────────────────────────────────────────────────────────

export interface Tool {
    /** Unique tool name (snake_case) */
    name: string;
    /** Human-readable description for the LLM */
    description: string;
    /** JSON Schema for the tool's input parameters */
    inputSchema: Record<string, unknown>;
    /** Execute the tool with the given input, return a string result */
    execute: (input: Record<string, unknown>) => Promise<string>;
    /** Whether this tool requires user approval before execution (Smart Approval) */
    needsApproval?: boolean;
}

const registry = new Map<string, Tool>();

/** Register a tool in the global registry */
export function registerTool(tool: Tool): void {
    if (registry.has(tool.name)) {
        throw new Error(`Tool "${tool.name}" is already registered.`);
    }
    registry.set(tool.name, tool);
}

/** Get all registered tools (for passing to the LLM) */
export function getAllTools(): Tool[] {
    return Array.from(registry.values());
}

/** Execute a tool by name. Throws if tool not found. */
export async function executeTool(
    name: string,
    input: Record<string, unknown>
): Promise<string> {
    const tool = registry.get(name);
    if (!tool) {
        throw new Error(`Unknown tool: "${name}"`);
    }
    return tool.execute(input);
}

// ─── Register Built-in Tools ────────────────────────────────────────────────

import { getCurrentTimeTool } from "./get-current-time.js";
import { webSearchTool, executeWebSearch } from "./web-search.js";
import { saveMemoryTool, executeSaveMemory } from "./save-memory.js";
import { accessGroupChatTool, executeAccessGroupChat } from "./access-group-chat.js";
import { scheduleTaskTool, executeScheduleTask, listTasksTool, executeListTasks, deleteTaskTool, executeDeleteTask } from "./schedule-task.js";
import { googleCalendarListTool, executeGoogleCalendarList, googleCalendarAddTool, executeGoogleCalendarAdd } from "./google-calendar.js";
import { googleGmailListTool, executeGoogleGmailList, googleGmailSendTool, executeGoogleGmailSend } from "./google-gmail.js";
import { googlePlacesTool, executeGooglePlacesSearch } from "./google-maps.js";
import { sendTelegramMessageTool, executeSendTelegramMessage } from "./send-telegram.js";
import { getOpenRouterAnalytics, setModelPriority } from "./manage-models.js";
import { makeCallTool } from "./voip.js";
import { systemInfoTool } from "./system-info.js";
import { CheckpointTool } from "./checkpoint.js";
import { UpdateDashboardTool } from "./update-dashboard.js";
import { manageSkillsTool } from "./manage-skills.js";
import { summarizeGroupTool, executeSummarizeGroup } from "./summarize-group.js";
import { listRepoDirTool, readRepoFileTool, writeRepoFileTool } from "./file_ops.js";
import { manage_newsletter_subscription } from "./manage-newsletter-subscription.js";

const manageNewsletterSubscriptionTool: Tool = {
  name: "manage_newsletter_subscription",
  description: "Verwaltet die Liste der Newsletter-Empfänger (Hinzufügen, Entfernen, Auflisten).",
  inputSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["add", "remove", "list"], description: "Die Aktion: add, remove oder list" },
      targetId: { type: "number", description: "Die Telegram Chat ID des Empfängers (für add/remove)" },
      targetName: { type: "string", description: "Der Name des Empfängers (für add)" }
    },
    required: ["action"]
  },
  needsApproval: true,
  execute: (input) => manage_newsletter_subscription(input as any)
};

registerTool(getCurrentTimeTool);
registerTool({
    ...webSearchTool,
    execute: executeWebSearch
});
registerTool({
    ...saveMemoryTool,
    execute: executeSaveMemory
});
registerTool({
    ...accessGroupChatTool,
    execute: executeAccessGroupChat
});
registerTool({
    ...scheduleTaskTool,
    execute: executeScheduleTask
});
registerTool({
    ...listTasksTool,
    execute: executeListTasks
});
registerTool({
    ...deleteTaskTool,
    needsApproval: true,
    execute: executeDeleteTask
});

// Google Workspace Tools
registerTool({
    ...googleCalendarListTool,
    execute: executeGoogleCalendarList
});
registerTool({
    ...googleCalendarAddTool,
    execute: executeGoogleCalendarAdd
});
registerTool({
    ...googleGmailListTool,
    execute: executeGoogleGmailList
});
registerTool({
    ...googleGmailSendTool,
    needsApproval: true,
    execute: executeGoogleGmailSend
});

registerTool({
    ...sendTelegramMessageTool,
    needsApproval: true,
    execute: executeSendTelegramMessage
});

registerTool({
    ...googlePlacesTool,
    execute: executeGooglePlacesSearch
});

registerTool({ 
    ...makeCallTool, 
    needsApproval: true 
});
registerTool(systemInfoTool);
registerTool(new CheckpointTool());
registerTool(new UpdateDashboardTool());
registerTool(manageSkillsTool);
registerTool(manageNewsletterSubscriptionTool);
registerTool({
    ...summarizeGroupTool,
    execute: executeSummarizeGroup
});
registerTool(listRepoDirTool);
registerTool(readRepoFileTool);
registerTool({
    ...writeRepoFileTool,
    needsApproval: true
});
