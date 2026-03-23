
import { Tool } from "./index.js";
import { generateAudio } from "../llm.js";
import { VoIPManager } from "../voip-manager.js";
import * as fs from "fs/promises";
import * as path from "path";
import { config } from "../config.js";
import { diagnostics } from "../diagnostics.js";
import * as fsSync from "fs";

export const makeCallTool: Tool = {
  name: "make_call",
  description: "DANGER: ONLY use this for urgent, mission-critical status reports or reminders that require the user's immediate attention via phone. NEVER use this just to say you are 'online' or for casual conversation. If you just want to answer a question, use a text response.",
  inputSchema: {
    type: "object",
    properties: {
      text: {
        type: "string",
        description: "The text to be read during the call (in German).",
      },
      peer_id: {
        type: "string",
        description: "Optional: The Telegram peer ID or username. Defaults to the primary user if not provided.",
      }
    },
    required: ["text"],
  },
  execute: executeMakeCall,
};

// Dedicated logger for VoIP tool to avoid contention on diagnostics.log
function toolLog(message: string) {
  const timestamp = new Date().toISOString();
  const entry = `[${timestamp}] ${message}\n`;
  console.log(`  📞 [VOIP-TOOL] ${message}`);
  try {
      fsSync.appendFileSync(path.join(process.cwd(), "save", "voip_tool.log"), entry);
  } catch (e) {}
}

async function executeMakeCall(input: Record<string, unknown>): Promise<string> {
  const text = input.text as string;
  const mainUserId = Array.from(config.allowedUserIds)[0];
  const peerId = (input.peer_id as string) || mainUserId.toString();
  
  try {
    toolLog(`START: Generating audio for call to ${peerId}...`);
    const audioBuffer = await generateAudio(text);
    
    // Save to a temporary file for the sidecar
    const tempPath = path.resolve("save", `call_${Date.now()}.mp3`);
    await fs.writeFile(tempPath, audioBuffer);
    
    toolLog(`Audio saved to ${tempPath}. Triggering sidecar call...`);
    const voip = VoIPManager.getInstance();
    
    // 1. Trigger Sidecar Call (Async Signaling)
    const sidecarResultPromise = voip.makeCall(peerId, tempPath);
    
    // Sidecar will handle the call signaling asynchronously

    const sidecarResult = await sidecarResultPromise;
    toolLog(`Sidecar signaling result: ${sidecarResult}`);

    // Clean up
    setTimeout(async () => {
      try {
        await fs.unlink(tempPath);
      } catch (e) {}
    }, 60000);

    return `Call initiated. Status: ${sidecarResult}.`;
  } catch (error: any) {
    toolLog(`FATAL ERROR: ${error.message}`);
    return `Failed to initiate call: ${error.message}`;
  }
}
