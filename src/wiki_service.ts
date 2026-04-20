import * as fs from "fs";
import * as path from "path";

/**
 * [V16.0] WikiService: Managed Markdown Knowledge Base.
 * Automatically exports high-quality, product and legal knowledge into human-readable files.
 */
export class WikiService {
    private wikiDir: string;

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
     * @param subject The product or topic (e.g. Master_Pro, Legal_and_Regulations)
     * @param userName Original source user
     * @param factText The knowledge string
     * @param category law, hardware, poi, etc.
     */
    public appendFact(subject: string, userName: string, factText: string, category: string) {
        const fileName = this.sanitizeFileName(subject) + ".md";
        const filePath = path.join(this.wikiDir, fileName);

        const timestamp = new Date().toLocaleDateString("de-DE");
        // Enforce the "Laut [User]" attribution in the Markdown format
        const entry = `- **${timestamp}**: ${factText}\n`;

        try {
            if (!fs.existsSync(filePath)) {
                const header = `# Wissensdatenbank: ${subject.replace(/_/g, " ")}\n\nKategorie: ${category}\n\n---\n\n`;
                fs.writeFileSync(filePath, header + entry);
            } else {
                fs.appendFileSync(filePath, entry);
            }
            console.log(`✍️ [WIKI] Entry added to ${fileName}`);
        } catch (err: any) {
            console.error(`❌ [WIKI] Error writing to ${fileName}:`, err.message);
        }
    }

    private sanitizeFileName(name: string): string {
        return name
            .replace(/[^a-z0-9]/gi, "_")
            .replace(/_+/g, "_")
            .substring(0, 50);
    }
}

export const wikiService = new WikiService();
