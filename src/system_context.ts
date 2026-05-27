import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";

/**
 * Service to gather real-time system and repository context for the AI prompt.
 * Implements the '80% Plumbing' architectural principle.
 * 
 * V24.0: Cached statt synchron bei jedem Request. Refresh alle 60s.
 */
export class SystemContextService {
    private static instance: SystemContextService;
    
    // V24.0: Cache für git status und recent changes
    private cachedGitStatus: string = "Git context not yet loaded";
    private cachedRecentFiles: string[] = [];
    private lastCacheUpdate = 0;
    private readonly CACHE_TTL_MS = 60_000; // 60 Sekunden

    private constructor() {}
    
    public static getInstance(): SystemContextService {
        if (!SystemContextService.instance) {
            SystemContextService.instance = new SystemContextService();
        }
        return SystemContextService.instance;
    }

    /**
     * V24.0: Refresh cache if older than TTL.
     * All blocking operations happen here, max once per minute.
     */
    private refreshCacheIfNeeded(): void {
        const now = Date.now();
        if (now - this.lastCacheUpdate < this.CACHE_TTL_MS) return;

        // Git status (with timeout protection)
        try {
            this.cachedGitStatus = execSync("git status --short", { 
                encoding: "utf-8", 
                timeout: 3000,
                cwd: process.cwd()
            }).trim();
        } catch (e) {
            this.cachedGitStatus = "Git context unavailable (Not a repo or git not installed).";
        }

        // Recent files (with node_modules exclusion)
        try {
            const srcDir = path.join(process.cwd(), "src");
            if (fs.existsSync(srcDir)) {
                const allFiles = this.getFilesRecursive(srcDir);
                this.cachedRecentFiles = allFiles
                    .map(file => {
                        try {
                            const stats = fs.statSync(file);
                            return { 
                                path: path.relative(process.cwd(), file), 
                                mtime: stats.mtime.getTime() 
                            };
                        } catch {
                            return { path: file, mtime: 0 };
                        }
                    })
                    .filter(f => f.mtime > 0)
                    .sort((a, b) => b.mtime - a.mtime)
                    .slice(0, 5)
                    .map(s => s.path);
            }
        } catch (e) {
            console.warn("⚠️ [SYSTEM_CONTEXT] Failed to gather recent changes:", e);
        }

        this.lastCacheUpdate = now;
    }

    /**
     * Returns a short summary of the current git status (cached).
     */
    public getGitStatus(): string {
        this.refreshCacheIfNeeded();
        return this.cachedGitStatus;
    }

    /**
     * Finds the most recently modified files in the src/ directory (cached).
     */
    public getRecentChanges(count: number = 5): string[] {
        this.refreshCacheIfNeeded();
        return this.cachedRecentFiles.slice(0, count);
    }

    /**
     * Recursively gets all files in a directory.
     * V24.0: Excludes node_modules and hidden directories.
     */
    private getFilesRecursive(dir: string): string[] {
        let results: string[] = [];
        let list: string[];
        try {
            list = fs.readdirSync(dir);
        } catch {
            return results;
        }
        
        for (let file of list) {
            // V24.0: Skip node_modules, .git, and other large dirs
            if (file === "node_modules" || file === ".git" || file.startsWith(".")) continue;
            
            const fullPath = path.resolve(dir, file);
            try {
                const stat = fs.statSync(fullPath);
                if (stat && stat.isDirectory()) {
                    results = results.concat(this.getFilesRecursive(fullPath));
                } else {
                    results.push(fullPath);
                }
            } catch {
                // Skip inaccessible files
            }
        }
        return results;
    }

    /**
     * Formats all gathered context into a Markdown block for the system prompt.
     * V24.0: Uses cached data, no blocking on the main thread.
     */
    public getFullContextBlock(): string {
        this.refreshCacheIfNeeded();
        const rootDir = process.cwd();

        let block = `\n\n--- \n## 🛡️ SYSTEM SITUATIONAL AWARENESS (V6.5)\n`;
        block += `Du bist in ein Live-Repository eingebettet. Nutze diesen Kontext, um präzisere Antworten zu geben.\n\n`;
        
        block += `### 📂 Repository State\n`;
        block += `- **Git Status**:\n\`\`\`\n${this.cachedGitStatus || "Clean (No changes)"}\n\`\`\`\n`;
        
        if (this.cachedRecentFiles.length > 0) {
            block += `- **Zuletzt geänderte Dateien (Top 5)**:\n`;
            this.cachedRecentFiles.forEach(f => {
                block += `  - \`${f}\`\n`;
            });
        }

        block += `\n### ⚙️ Environment\n`;
        block += `- **Root Path**: \`${rootDir}\`\n`;
        block += `- **Active Workspace**: Gravity Claw (Jolie)\n`;

        return block;
    }
}
