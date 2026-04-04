
import * as fs from 'fs';
import * as path from 'path';

interface ToolApprovalData {
  approvals: Record<string, number>; // tool_name -> count
  permanentlyApproved: string[];
}

export class ApprovalManager {
  private static instance: ApprovalManager;
  private filePath = path.join(process.cwd(), 'save', 'tool_approvals.json');
  private data: ToolApprovalData = { approvals: {}, permanentlyApproved: [] };
  private threshold = 3;

  private constructor() {
    this.load();
  }

  public static getInstance(): ApprovalManager {
    if (!ApprovalManager.instance) {
      ApprovalManager.instance = new ApprovalManager();
    }
    return ApprovalManager.instance;
  }

  private load() {
    if (fs.existsSync(this.filePath)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      } catch (e) {
        console.error("❌ [APPROVAL] Failed to load approvals:", e);
      }
    }
  }

  private save() {
    try {
      if (!fs.existsSync(path.dirname(this.filePath))) fs.mkdirSync(path.dirname(this.filePath));
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
    } catch (e) {
      console.error("❌ [APPROVAL] Failed to save approvals:", e);
    }
  }

  public isApproved(toolName: string): boolean {
    return this.data.permanentlyApproved.includes(toolName);
  }

  public recordApproval(toolName: string) {
    if (this.isApproved(toolName)) return;

    this.data.approvals[toolName] = (this.data.approvals[toolName] || 0) + 1;
    if (this.data.approvals[toolName] >= this.threshold) {
      this.data.permanentlyApproved.push(toolName);
      console.log(`✨ [APPROVAL] Tool '${toolName}' is now SMART-APPROVED (Threshold ${this.threshold} reached).`);
    }
    this.save();
  }

  public resetApprovals() {
    this.data = { approvals: {}, permanentlyApproved: [] };
    this.save();
  }

  public async getPermissionsSummary(): Promise<{ tool: string; status: string; count: number }[]> {
    const { getAllTools } = await import('./tools/index.js');
    const tools = getAllTools();
    return tools.map((t: any) => {
      if (!t.needsApproval) return { tool: t.name, status: "Freigegeben ✅", count: 3 };
      if (this.isApproved(t.name)) return { tool: t.name, status: "Smart-Approved 🧠", count: 3 };
      return { tool: t.name, status: "Eingeschränkt 🛡️", count: this.data.approvals[t.name] || 0 };
    });
  }

  public async syncHandbook() {
    const summary = await this.getPermissionsSummary();
    const handbookPath = path.join(process.cwd(), 'save', 'audit', 'PERMISSIONS_HANDBOOK.md');
    
    let content = `# 🔐 Jolie Permissions & Governance Handbook\n\n`;
    content += `Dieses Handbuch dokumentiert alle Jolie (Gravity Claw) erteilten Freiheiten. Letztes Update: ${new Date().toLocaleString('de-DE')}\n\n---\n\n`;
    content += `## 🛡️ Tool-Matrix (Smart Approval Status)\n\n`;
    content += `| Tool-Name | Status | Progress |\n`;
    content += `| :--- | :--- | :--- |\n`;
    
    summary.filter(s => s.status !== "Freigegeben ✅").forEach(s => {
       content += `| \`${s.tool}\` | ${s.status} | ${s.count} / 3 |\n`;
    });

    content += `\n---\n\n## 🟢 Aktive Freiheiten (Automatisch)\n\n`;
    summary.filter(s => s.status === "Freigegeben ✅" || s.status === "Smart-Approved 🧠").forEach(s => {
       content += `*   **${s.tool}**: ${s.status}\n`;
    });

    content += `\n\n--- \n*Generated automatically by Sentinel Governance Suite.*`;
    
    try {
      fs.writeFileSync(handbookPath, content);
      console.log("  🧪 [APPROVAL] Permissions Handbook synchronized.");
    } catch (e) {
      console.error("❌ Failed to sync handbook:", e);
    }
  }
}
