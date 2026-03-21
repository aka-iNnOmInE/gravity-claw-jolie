import { Tool } from "./index.js";
import * as fs from "fs/promises";
import * as path from "path";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export class CheckpointTool implements Tool {
  name = "checkpoint";
  description = "Creates a 'Save Point' (zip backup) of the current project state (src, public, docs, package.json). Use this BEFORE making large, multi-file changes.";
  
  inputSchema = {
    type: "object",
    properties: {
      label: {
        type: "string",
        description: "A short label for the checkpoint (e.g., 'before_voip_refactor')."
      }
    }
  };

  async execute(args: { label?: string }): Promise<string> {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const label = args.label ? `_${args.label.replace(/\s+/g, "_")}` : "";
      const backupDir = path.join(process.cwd(), "save", "checkpoints");
      const backupFile = path.join(backupDir, `checkpoint_${timestamp}${label}.zip`);

      // Ensure directory exists
      await fs.mkdir(backupDir, { recursive: true });

      // Use PowerShell Compress-Archive for broad Windows compatibility
      const command = `powershell -Command "Compress-Archive -Path src, public, docs, package.json, tsconfig.json, AI_NAVIGATION.md, STABILITY_DIRECTIVE.md -DestinationPath '${backupFile}' -Force"`;
      
      await execAsync(command);

      return `✅ Checkpoint created: ${path.basename(backupFile)}. Location: save/checkpoints/`;
    } catch (error: any) {
      return `❌ Failed to create checkpoint: ${error.message}`;
    }
  }
}
