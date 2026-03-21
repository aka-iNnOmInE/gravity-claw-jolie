
import { Tool } from "./index.js";
import { getSystemStatusReport, getSystemStatusSummary } from "../status_info.js";
import { getSystemHelpText, getSystemHelpSummary } from "../help_info.js";

export const systemInfoTool: Tool = {
  name: "get_system_info",
  description: "Retrieves technical system status (credits, logs, tasks) or general help information about Jolie's capabilities.",
  inputSchema: {
    type: "object",
    properties: {
      type: {
        type: "string",
        enum: ["status", "help"],
        description: "The type of information to retrieve.",
      },
    },
    required: ["type"],
  },
  execute: executeGetSystemInfo,
};

async function executeGetSystemInfo(input: Record<string, unknown>): Promise<string> {
  const type = input.type as string;
  
  if (type === "status") {
    const report = await getSystemStatusReport(true);
    const summary = getSystemStatusSummary();
    return `${report.text}\n\n<!-- SPEECH_SUMMARY: ${summary} -->`;
  } else {
    const help = getSystemHelpText();
    const summary = getSystemHelpSummary();
    return `${help.text}\n\n<!-- SPEECH_SUMMARY: ${summary} -->`;
  }
}
