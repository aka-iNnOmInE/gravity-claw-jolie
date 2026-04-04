import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

/**
 * Service to gather real-time system and repository context for the AI prompt.
 * Implements the '80% Plumbing' architectural principle.
 */
export class SystemContextService {
    private static instance: SystemContextService;
    
    private constructor() {}
    
    public static getInstance(): SystemContextService {
        if (!SystemContextService.instance) {
            SystemContextService.instance = new SystemContextService();
        }
        return SystemContextService.instance;
    }

    /**
     * Returns a short summary of the current git status.
     */
    public getGitStatus(): string {
        try {
            return execSync("git status --short", { encoding: "utf-8", timeout: 2000 }).trim();
        } catch (e) {
            return "Git context unavailable (Not a repo or git not installed).";
        }
    }

    /**
     * Finds the most recently modified files in the src/ directory.
     */
    public getRecentChanges(count: number = 5): string[] {
        try {
            const rootDir = process.cwd();
            const srcDir = path.join(rootDir, "src");
            
            if (!fs.existsSync(srcDir)) return [];
            
            const allFiles = this.getFilesRecursive(srcDir);
            
            const sorted = allFiles
                .map(file => {
                    try {
                        const stats = fs.statSync(file);
                        return { 
                            path: path.relative(rootDir, file), 
                            mtime: stats.mtime.getTime() 
                        };
                    } catch (err) {
                        return { path: file, mtime: 0 };
                    }
                })
                .filter(f => f.mtime > 0)
                .sort((a, b) => b.mtime - a.mtime)
                .slice(0, count);
            
            return sorted.map(s => s.path);
        } catch (e) {
            console.warn("⚠️ [SYSTEM_CONTEXT] Failed to gather recent changes:", e);
            return [];
        }
    }

    /**
     * Recursively gets all files in a directory.
     */
    private getFilesRecursive(dir: string): string[] {
        let results: string[] = [];
        const list = fs.readdirSync(dir);
        
        for (let file of list) {
            file = path.resolve(dir, file);
            const stat = fs.statSync(file);
            if (stat && stat.isDirectory()) {
                results = results.concat(this.getFilesRecursive(file));
            } else {
                results.push(file);
            }
        }
        return results;
    }

    /**
     * Formats all gathered context into a Markdown block for the system prompt.
     */
    public getFullContextBlock(): string {
        const gitStatus = this.getGitStatus();
        const recentFiles = this.getRecentChanges();
        const rootDir = process.cwd();

        let block = `\n\n--- \n## 🛡️ SYSTEM SITUATIONAL AWARENESS (V6.5)\n`;
        block += `Du bist in ein Live-Repository eingebettet. Nutze diesen Kontext, um präzisere Antworten zu geben.\n\n`;
        
        block += `### 📂 Repository State\n`;
        block += `- **Git Status**:\n\`\`\`\n${gitStatus || "Clean (No changes)"}\n\`\`\`\n`;
        
        if (recentFiles.length > 0) {
            block += `- **Zuletzt geänderte Dateien (Top 5)**:\n`;
            recentFiles.forEach(f => {
                block += `  - \`${f}\`\n`;
            });
        }

        block += `\n### ⚙️ Environment\n`;
        block += `- **Root Path**: \`${rootDir}\`\n`;
        block += `- **Active Workspace**: Gravity Claw (Jolie)\n`;

        return block;
    }
}
