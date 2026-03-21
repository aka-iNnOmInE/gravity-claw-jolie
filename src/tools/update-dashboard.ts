import { Tool } from "./index.js";
import { emitDashUpdate } from "../web-server.js";

export class UpdateDashboardTool implements Tool {
  name = "update_dashboard";
  description = "Updates the Manager Dashboard with the current task, risk radius, last checkpoint, or a step-by-step plan. Use this often to keep the user informed.";
  
  inputSchema = {
    type: "object",
    properties: {
      task: { type: "string", description: "The high-level task name." },
      radius: { type: "string", description: "The risk level or blast radius (e.g., 'Low', 'Medium (3 files)', 'Critical')." },
      checkpoint: { type: "string", description: "Name/Path of the last successful checkpoint." },
      plan: { 
        type: "array", 
        items: { type: "string" }, 
        description: "A list of steps for the current plan." 
      },
      memory: { type: "number", description: "Current history fullness (0-100)." },
      step: { type: "number", description: "Current iteration step." },
      max_steps: { type: "number", description: "Max allowed iteration steps." }
    }
  };

  async execute(args: { task?: string; radius?: string; checkpoint?: string; plan?: string[]; memory?: number; step?: number; max_steps?: number }): Promise<string> {
    emitDashUpdate(args);
    return "✅ Dashboard updated successfully.";
  }
}
