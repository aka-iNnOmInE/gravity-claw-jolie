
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
    
    // 🎤 Phase 42: Send Voice Message as proactive fallback
    try {
      const { Api } = await import("telegram/tl/index.js");
      const client = voip.getClient();
      
      if (!client) {
        toolLog("ERROR: GramJS Client NOT found in VoIPManager!");
      } else {
        toolLog(`Proactive Step: Resolving entity for ${peerId}...`);
        
        let targetId: any = peerId;
        if (typeof peerId === "string" && /^-?\d+$/.test(peerId)) {
          targetId = BigInt(peerId);
        }

        // Force Entity Resolution to prevent "Can't find peer" errors
        const entity = await client.getEntity(targetId).catch(() => targetId);
        
        toolLog(`Entity resolved. Sending loud notification...`);

        // 🔔 Loud Notification Alert
        await Promise.race([
          client.sendMessage(entity, {
            message: "🎙️ **Audio-Bericht (Backup):** Da der Live-Anruf in Privat-Chats oft eingeschränkt ist, habe ich dir den Bericht hier als Sprachnachricht gesendet. Bitte unten abspielen! 👇"
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Notification timeout")), 5000))
        ]).catch(e => toolLog(`Notification failed/timed out: ${e.message}`));

        toolLog(`Sending Voice Message file...`);

        // 🎙️ Send Voice File
        const sendResult = await Promise.race([
          client.sendFile(entity, {
            file: tempPath,
            voice: true,
            attributes: [new Api.DocumentAttributeAudio({ voice: true, duration: 0 })]
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("File send timeout")), 15000))
        ]);
        
        toolLog(`Voice message send status: ${sendResult ? "SUCCESS" : "FAIL"}`);
      }
    } catch (ve: any) {
      toolLog(`BACKUP LOGIC FAILED: ${ve.message}\nStack: ${ve.stack}`);
    }

    const sidecarResult = await sidecarResultPromise;
    toolLog(`Sidecar signaling result: ${sidecarResult}`);

    // Clean up
    setTimeout(async () => {
      try {
        await fs.unlink(tempPath);
      } catch (e) {}
    }, 60000);

    return `Call initiated. Status: ${sidecarResult}. Backup voice message also sent to chat.`;
  } catch (error: any) {
    toolLog(`FATAL ERROR: ${error.message}`);
    return `Failed to initiate call: ${error.message}`;
  }
}
