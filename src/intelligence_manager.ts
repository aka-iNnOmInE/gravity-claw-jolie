import * as fs from "fs";
// RESTART_FORCE: 2026-04-03 23:35:00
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
    keywords: string[]; // Bilingual keywords for search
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

        console.log("🧠 [INTEL] Refreshing Intelligence Index...");

        // 1. Scan save/audit
        try {
            const auditDir = path.join(root, "save", "audit");
            if (fs.existsSync(auditDir)) {
                const files = fs.readdirSync(auditDir);
                files.forEach(f => {
                    try {
                        const fullPath = path.join(auditDir, f);
                        if (f.endsWith(".md")) {
                            const category = f.includes("MASTER_CODEX") ? "Core Manual" : "Strategy & Audits";
                            newDocs.push(this.parseDoc(fullPath, category, "/docs/audit/" + f));
                        }
                    } catch (e) { console.error(`❌ [INTEL] Error parsing audit doc ${f}:`, e); }
                });
            }
        } catch (e) { console.error("❌ [INTEL] Error scanning audit dir:", e); }

        // 2. Scan .agents/skills
        try {
            const skillsDir = path.join(root, ".agents", "skills");
            if (fs.existsSync(skillsDir)) {
                const files = fs.readdirSync(skillsDir);
                files.forEach(f => {
                    try {
                        if (f.endsWith(".md") && !f.includes("TEMPLATE")) {
                            const fullPath = path.join(skillsDir, f);
                            newDocs.push(this.parseDoc(fullPath, "Active Skills", "/docs/skills/" + f));
                        }
                    } catch (e) { console.error(`❌ [INTEL] Error parsing skill doc ${f}:`, e); }
                });
            }
        } catch (e) { console.error("❌ [INTEL] Error scanning skills dir:", e); }

        // 3. Scan root for Journals
        try {
            const rootFiles = fs.readdirSync(root);
            rootFiles.forEach(f => {
                try {
                    if (f.startsWith("Session_Journal") && f.endsWith(".html")) {
                        const fullPath = path.join(root, f);
                        newDocs.push(this.parseDoc(fullPath, "Session Journals", "/docs/root/" + f));
                    }
                } catch (e) { console.error(`❌ [INTEL] Error parsing journal ${f}:`, e); }
            });
        } catch (e) { console.error("❌ [INTEL] Error scanning root dir:", e); }

        // 4. Scan save/wiki for EUC Entity Wiki
        try {
            const wikiDir = path.join(root, "save", "wiki");
            if (fs.existsSync(wikiDir)) {
                const files = fs.readdirSync(wikiDir);
                files.forEach(f => {
                    try {
                        if (f.endsWith(".md")) {
                            const fullPath = path.join(wikiDir, f);
                            let category = "EUC General";
                            const lowerF = f.toLowerCase();
                            
                            if (lowerF.includes("_entity")) {
                                category = "Community Profile";
                            } else if (lowerF.includes("begode") || lowerF.includes("inmotion") || lowerF.includes("leaperkim") || lowerF.includes("kingsong") || lowerF.includes("extremebull") || lowerF.includes("veteran") || lowerF.includes("sherman") || lowerF.includes("lynx") || lowerF.includes("patton") || lowerF.includes("v11") || lowerF.includes("v12") || lowerF.includes("v13") || lowerF.includes("v14") || lowerF.includes("master") || lowerF.includes("commander")) {
                                category = "Wheels & Brands";
                            } else if (lowerF.includes("akku") || lowerF.includes("batter") || lowerF.includes("charger") || lowerF.includes("lader") || lowerF.includes("bms") || lowerF.includes("volt") || lowerF.includes("amp")) {
                                category = "Battery & Charging";
                            } else if (lowerF.includes("reifen") || lowerF.includes("tire") || lowerF.includes("pad") || lowerF.includes("seat") || lowerF.includes("sitz") || lowerF.includes("pedal") || lowerF.includes("suspension") || lowerF.includes("feder") || lowerF.includes("dämpfer")) {
                                category = "Parts & Mods";
                            } else if (lowerF.includes("helm") || lowerF.includes("protekt") || lowerF.includes("gear") || lowerF.includes("guard") || lowerF.includes("schuh") || lowerF.includes("stiefel")) {
                                category = "Safety Gear";
                            }
                            
                            newDocs.push(this.parseDoc(fullPath, category, "/docs/wiki/" + f));
                        }
                    } catch (e) { console.error(`❌ [INTEL] Error parsing wiki doc ${f}:`, e); }
                });
            }
        } catch (e) { console.error("❌ [INTEL] Error scanning wiki dir:", e); }

        // Sort: MASTER_CODEX always first, then by date (newest first)
        this.docs = newDocs.sort((a, b) => {
            if (a.category === "Core Manual") return -1;
            if (b.category === "Core Manual") return 1;
            return b.lastModified - a.lastModified;
        });
        
        console.log(`✅ [INTEL] Index refreshed: ${this.docs.length} documents found.`);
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
            if (h1Match) {
                // Remove prefix icons if present
                title = h1Match[1].replace(/^[🪐🏗️🎯🛡️🧩⚖️📐🏁📚📚]+\s*/, '').trim();
            }
        } else {
            const titleMatch = content.match(/<title>(.+)<\/title>/i);
            if (titleMatch) title = titleMatch[1].trim();
        }

        // Relevance logic
        let relevance: 'high' | 'medium' | 'low' = 'medium';
        if (category === "Core Manual") relevance = 'high';
        
        const ageInDays = (Date.now() - stats.mtimeMs) / (1000 * 60 * 60 * 24);
        if (ageInDays < 3 && relevance !== 'high') relevance = 'high';
        if (ageInDays > 60) relevance = 'low';

        return {
            id: "doc_" + path.basename(absPath).toLowerCase().replace(/[^a-z0-9]/g, '_'),
            title,
            category,
            filename: path.basename(absPath).toLowerCase(),
            path: webPath,
            absPath,
            lastModified: stats.mtimeMs,
            type,
            relevance,
            keywords: this.extractKeywords(title, category, path.basename(absPath))
        };
    }

    private extractKeywords(title: string, category: string, filename: string): string[] {
        const keywords = new Set<string>();
        const add = (val: string) => {
            if (!val) return;
            val.toLowerCase().split(/[^a-zäöüß0-9]/).forEach(k => {
                if (k.length > 2) keywords.add(k);
            });
        };

        add(title);
        add(category);
        add(filename);

        // 🧠 [V6.5] Bilingual Mapping Hub
        const translations: Record<string, string[]> = {
            "audit": ["prüfung", "kontrolle", "bericht", "review"],
            "strategy": ["strategie", "planung", "vorgehen"],
            "manual": ["handbuch", "anleitung", "hilfe", "guide"],
            "core": ["kern", "basis", "grundlagen"],
            "skills": ["fähigkeiten", "funktionen", "tools"],
            "journal": ["tagebuch", "verlauf", "historie"],
            "health": ["gesundheit", "status", "zustand"],
            "resilience": ["widerstandsfähigkeit", "resilienz", "stabilität"],
            "plan": ["entwurf", "vorhaben", "roadmap"],
            "economics": ["ökonomie", "kosten", "budget", "preise"],
            "identity": ["identität", "persona", "profil"],
            "security": ["sicherheit", "schutz", "safe"],
            "permissions": ["berechtigungen", "zugriff", "rechte"],
            "newsletter": ["nachrichten", "zusammenfassung", "bericht"]
        };

        // If any of the keys match our metadata, add all its translations
        const allMetadata = (title + " " + category + " " + filename).toLowerCase();
        Object.keys(translations).forEach(key => {
            if (allMetadata.includes(key) || translations[key].some(t => allMetadata.includes(t))) {
                keywords.add(key);
                translations[key].forEach(t => keywords.add(t));
            }
        });

        return Array.from(keywords);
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
