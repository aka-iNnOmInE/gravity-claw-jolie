import * as fs from "fs";
import * as path from "path";

export interface IntelDoc {
    id: string;
    title: string;
    category: string;
    filename: string;
    path: string; // Web accessible path
    absPath: string; // Local filesystem path
    lastModified: number;
    type: 'md' | 'html';
    relevance: 'high' | 'medium' | 'low';
}

export class IntelligenceManager {
    private static instance: IntelligenceManager;
    private docs: IntelDoc[] = [];

    private constructor() {}

    public static getInstance(): IntelligenceManager {
        if (!IntelligenceManager.instance) {
            IntelligenceManager.instance = new IntelligenceManager();
        }
        return IntelligenceManager.instance;
    }

    public async refreshIndex(): Promise<IntelDoc[]> {
        const newDocs: IntelDoc[] = [];
        const root = process.cwd();

        // 1. Scan save/audit
        const auditDir = path.join(root, "save", "audit");
        if (fs.existsSync(auditDir)) {
            const files = fs.readdirSync(auditDir);
            files.forEach(f => {
                if (f.endsWith(".md")) {
                    const fullPath = path.join(auditDir, f);
                    newDocs.push(this.parseDoc(fullPath, "Strategy & Audits", "/docs/audit/" + f));
                }
            });
        }

        // 2. Scan root for Journals and key Docs
        const rootFiles = fs.readdirSync(root);
        rootFiles.forEach(f => {
            if (f.startsWith("Session_Journal") && f.endsWith(".html")) {
                const fullPath = path.join(root, f);
                newDocs.push(this.parseDoc(fullPath, "Session Journals", "/docs/root/" + f));
            } else if (f.endsWith(".md") && !f.startsWith("README")) {
                const fullPath = path.join(root, f);
                newDocs.push(this.parseDoc(fullPath, "Project Docs", "/docs/root/" + f));
            }
        });

        // Sort by date (newest first)
        this.docs = newDocs.sort((a, b) => b.lastModified - a.lastModified);
        return this.docs;
    }

    private parseDoc(absPath: string, category: string, webPath: string): IntelDoc {
        const stats = fs.statSync(absPath);
        const content = fs.readFileSync(absPath, "utf-8");
        const type = absPath.endsWith(".html") ? 'html' : 'md';
        
        // Extract Title
        let title = path.basename(absPath);
        if (type === 'md') {
            const h1Match = content.match(/^#\s+(.+)$/m);
            if (h1Match) title = h1Match[1].trim();
        } else {
            const titleMatch = content.match(/<title>(.+)<\/title>/i);
            if (titleMatch) title = titleMatch[1].trim();
        }

        // Relevance logic (heuristic: recent + keyword)
        let relevance: 'high' | 'medium' | 'low' = 'medium';
        const ageInDays = (Date.now() - stats.mtimeMs) / (1000 * 60 * 60 * 24);
        if (ageInDays < 7) relevance = 'high';
        if (ageInDays > 30) relevance = 'low';

        return {
            id: Buffer.from(absPath).toString('base64').slice(0, 16),
            title,
            category,
            filename: path.basename(absPath),
            path: webPath,
            absPath,
            lastModified: stats.mtimeMs,
            type,
            relevance
        };
    }

    public getDocs(): IntelDoc[] {
        return this.docs;
    }

    public search(term: string): IntelDoc[] {
        const t = term.toLowerCase();
        return this.docs.filter(d => 
            d.title.toLowerCase().includes(t) || 
            d.category.toLowerCase().includes(t) ||
            d.filename.toLowerCase().includes(t)
        );
    }
}
