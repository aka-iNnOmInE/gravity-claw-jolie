import { spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { emitDashUpdate } from "./dash-events.js";

/**
 * [V17.0] WikiService: Managed Markdown Knowledge Base.
 * Automatically exports high-quality knowledge into human-readable files.
 * Now with Dashboard live-update and auto-index rebuild.
 */
export class WikiService {
    private wikiDir: string;
    private writeCount: number = 0;
    private readonly INDEX_REBUILD_INTERVAL = 50; // Rebuild TOC every 50 writes

    constructor(baseDir: string = "save/wiki") {
        this.wikiDir = path.isAbsolute(baseDir) ? baseDir : path.join(process.cwd(), baseDir);
        this.ensureDir();
    }

    private ensureDir() {
        if (!fs.existsSync(this.wikiDir)) {
            fs.mkdirSync(this.wikiDir, { recursive: true });
            console.log(`📂 [WIKI] Directory created: ${this.wikiDir}`);
        }
    }

    /**
     * Updates/Appends a fact to a specific Wiki file.
     * Emits a Dashboard update and periodically rebuilds the index.
     */
    public async appendFact(subject: string, userName: string, factText: string, category: string) {
        const fileName = this.sanitizeFileName(subject) + ".md";
        const filePath = path.join(this.wikiDir, fileName);

        const timestamp = new Date().toLocaleDateString("de-AT");
        const entry = `- **${timestamp}** *(Quelle: ${userName})*: ${factText}\n`;

        try {
            const isNew = !fs.existsSync(filePath); // Exists check can stay synchronous for simplicity, it's very fast. Or we can use try catch stat.
            if (isNew) {
                const header = `# Wissensdatenbank: ${subject.replace(/_/g, " ")}\n\nKategorie: \`${category}\`\n\n---\n\n`;
                await fs.promises.writeFile(filePath, header + entry);
            } else {
                await fs.promises.appendFile(filePath, entry);
            }

            this.writeCount++;
            console.log(`✍️ [WIKI] Entry added to ${fileName} (Total writes: ${this.writeCount})`);

            // 📡 Live Dashboard Notification
            emitDashUpdate({
                task: `📚 Wiki aktualisiert: "${subject.replace(/_/g, " ")}" — ${factText.slice(0, 60)}...`,
                wikiUpdate: { subject, category, fileName, isNew }
            });

            // 🔄 Periodischer Index-Rebuild (non-blocking)
            if (this.writeCount % this.INDEX_REBUILD_INTERVAL === 0) {
                setImmediate(() => this.rebuildIndex());
            }
        } catch (err: any) {
            console.error(`❌ [WIKI] Error writing to ${fileName}:`, err.message);
        }
    }

    /**
     * Returns a summary of the current wiki state for status reports.
     */
    public getStats(): { fileCount: number; totalSizeKB: number; lastUpdated: string } {
        try {
            const files = fs.readdirSync(this.wikiDir).filter(f => f.endsWith(".md") && f !== "INDEX.md" && f !== "TOC.md");
            const totalSize = files.reduce((sum, f) => sum + fs.statSync(path.join(this.wikiDir, f)).size, 0);
            return {
                fileCount: files.length,
                totalSizeKB: Math.round(totalSize / 1024),
                lastUpdated: new Date().toLocaleString("de-AT")
            };
        } catch {
            return { fileCount: 0, totalSizeKB: 0, lastUpdated: "unbekannt" };
        }
    }

    /**
     * Triggers index rebuild via the external script (non-blocking).
     */
    private rebuildIndex() {
        try {
            const child = spawn("npx", ["tsx", "scripts/generate_wiki_index.ts"], {
                cwd: process.cwd(),
                stdio: "ignore",
                detached: true,
                shell: true
            });
            child.on('error', (err) => {
                console.error("⚠️ [WIKI] Index rebuild spawn error (non-fatal):", err.message);
            });
            child.unref();
            console.log("🔄 [WIKI] Index rebuild triggered in background.");
        } catch (err: any) {
            console.error("⚠️ [WIKI] Index rebuild failed (non-fatal):", err.message);
        }
    }

    private sanitizeFileName(name: string): string {
        return name
            .replace(/[^a-z0-9äöüÄÖÜß]/gi, "_")
            .replace(/_+/g, "_")
            .substring(0, 50);
    }
}

export const wikiService = new WikiService();
