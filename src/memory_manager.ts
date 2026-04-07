// ─── Memory Manager (V11.0) ──────────────────────────────────────────────────
// Active Memory Management with Conflict Resolution (Option A+)
// Inspired by Mem0 patterns, ported to TypeScript with CLARIFY nuance protection.
//
// Flow: Extract Facts → Search for Conflicts → Resolve (ADD/UPDATE/DELETE/CLARIFY)

import { randomUUID } from "crypto";
import { chat, type Message } from "./llm.js";
import { searchMemories, addMemory as addVectorMemory } from "./vector_store.js";
import { IdentityService, type UserFact, type MemoryOperation } from "./identity_service.js";
import { diagnostics } from "./diagnostics.js";

// ─── Prompts ─────────────────────────────────────────────────────────────────

const FACT_EXTRACTION_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul. Deine Aufgabe ist es, aus einer Konversation konkrete, speicherbare Fakten über den Nutzer herauszufiltern.

REGELN:
- Extrahiere NUR Fakten über den NUTZER (nicht über den Assistenten).
- Jeder Fakt muss eigenständig verständlich sein (kein Verweis auf "er/sie/es").
- Ignoriere Small Talk, Grüße und Fragen ohne Informationsgehalt.
- Erkenne die Sprache des Nutzers und speichere Fakten in derselben Sprache.
- Kategorisiere jeden Fakt: "vorliebe", "abneigung", "person", "ort", "beruf", "gewohnheit", "projekt", "sonstiges"

BEISPIELE:
Input: "Ich trinke morgens immer einen Espresso, bevor ich ins Büro fahre."
Output: {"facts": [{"text": "Trinkt morgens immer Espresso", "category": "gewohnheit"}, {"text": "Fährt ins Büro (pendelt zur Arbeit)", "category": "gewohnheit"}]}

Input: "Hi, wie geht's?"
Output: {"facts": []}

Input: "Mein Bruder Marc hat am 20. März Geburtstag."
Output: {"facts": [{"text": "Hat einen Bruder namens Marc", "category": "person"}, {"text": "Marcs Geburtstag ist am 20. März", "category": "person"}]}

Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"text": "...", "category": "..."}]}`;


const CONFLICT_RESOLUTION_PROMPT = `Du bist der Gedächtnis-Manager von Jolie, einer KI-Assistentin. Deine Aufgabe ist es, NEUES Wissen mit BESTEHENDEM Wissen abzugleichen.

Für jeden neuen Fakt, verglichen mit den bestehenden Fakten, entscheide:

1. **ADD** – Der neue Fakt ist völlig neue Information (kein Bezug zu Bestehendem).
2. **UPDATE** – Der neue Fakt ersetzt oder korrigiert einen bestehenden Fakt eindeutig.
   → Gib die ID des zu ersetzenden Fakts an.
3. **DELETE** – Der neue Fakt macht einen bestehenden Fakt ungültig (direkte Negation).
   → Gib die ID des zu löschenden Fakts an.
4. **NONE** – Der neue Fakt ist bereits bekannt (Duplikat oder semantisch identisch).
   → Kein Handlungsbedarf.
5. **CLARIFY** – Es gibt einen potenziellen Widerspruch oder eine Nuance, die NICHT eindeutig auflösbar ist.
   → Beispiel: "Mag Kaffee" vs. "Trinkt morgens Tee" – beides könnte stimmen (situativ).
   → Gib die ID des möglicherweise betroffenen Fakts und eine Rückfrage an.

WICHTIG:
- Wähle CLARIFY nur, wenn ECHTE Unsicherheit besteht, nicht bei offensichtlichen Updates.
- "Ich mag jetzt Tee statt Kaffee" → UPDATE (eindeutig)
- "Morgens trinke ich lieber Tee" vs. "Mag Kaffee" → CLARIFY (situativ, beides könnte stimmen)
- Bei CLARIFY: Formuliere eine natürliche, freundliche Rückfrage auf Deutsch.

Antworte AUSSCHLIESSLICH im JSON-Format:
{
  "decisions": [
    {
      "new_fact": "...",
      "action": "ADD|UPDATE|DELETE|NONE|CLARIFY",
      "target_id": null,
      "replacement_text": null,
      "clarify_question": null
    }
  ]
}`;


// ─── Types ───────────────────────────────────────────────────────────────────

interface ExtractedFact {
    text: string;
    category: string;
}

interface ResolutionDecision {
    new_fact: string;
    category?: string;
    action: MemoryOperation;
    target_id: string | null;
    replacement_text: string | null;
    clarify_question: string | null;
}

export interface MemoryUpdateResult {
    added: string[];
    updated: string[];
    deleted: string[];
    clarifications: { question: string; oldFact: string; newFact: string }[];
    noChange: number;
}

// ─── Manager ─────────────────────────────────────────────────────────────────

export class MemoryManager {
    private static instance: MemoryManager;
    private identity: IdentityService;
    private processingLock = false;

    private constructor() {
        this.identity = IdentityService.getInstance();
    }

    public static getInstance(): MemoryManager {
        if (!MemoryManager.instance) {
            MemoryManager.instance = new MemoryManager();
        }
        return MemoryManager.instance;
    }

    /**
     * Main entry point: Process a user message and update long-term memory.
     * Called asynchronously after each interaction (non-blocking).
     */
    public async processInteraction(
        userName: string,
        userMessage: string,
        assistantResponse: string,
        silentMode = false,
        context?: string,
        source?: { chatId?: string; topicId?: string }
    ): Promise<MemoryUpdateResult> {
        // Prevent concurrent processing (race condition guard)
        if (this.processingLock) {
            console.log("  🧠 [MEMORY] Skipping – already processing.");
            return { added: [], updated: [], deleted: [], clarifications: [], noChange: 0 };
        }
        this.processingLock = true;

        try {
            console.log("  🧠 [MEMORY] V11 Active Memory Processing started...");

            // ─── Step 1: Extract Facts ───────────────────────────────────────
            const facts = await this.extractFacts(userMessage, assistantResponse, context);
            if (facts.length === 0) {
                console.log("  🧠 [MEMORY] No new facts extracted.");
                return { added: [], updated: [], deleted: [], clarifications: [], noChange: 0 };
            }
            console.log(`  🧠 [MEMORY] Extracted ${facts.length} fact(s): ${facts.map(f => f.text).join(", ")}`);

            // ─── Step 2: Search for Conflicts ────────────────────────────────
            const existingFacts = this.getActiveFacts(userName);
            
            // Also search vector store for semantic matches
            const semanticMatches: { factText: string; matches: { text: string; score: number }[] }[] = [];
            for (const fact of facts) {
                try {
                    const results = await searchMemories(fact.text, 5);
                    semanticMatches.push({
                        factText: fact.text,
                        matches: results.filter(r => r.score > 0.6), // Higher threshold for conflict detection
                    });
                } catch {
                    semanticMatches.push({ factText: fact.text, matches: [] });
                }
            }

            // ─── Step 3: Resolve Conflicts ───────────────────────────────────
            const decisions = await this.resolveConflicts(facts, existingFacts, semanticMatches);

            // ─── Step 4: Execute Decisions ────────────────────────────────────
            const result = await this.executeDecisions(userName, decisions, silentMode, source);

            console.log(
                `  🧠 [MEMORY] Resolution complete: +${result.added.length} added, ~${result.updated.length} updated, -${result.deleted.length} deleted, ?${result.clarifications.length} clarify, =${result.noChange} unchanged`
            );
            return result;
        } catch (err: any) {
            console.error(`  ❌ [MEMORY] Processing failed: ${err.message}`);
            diagnostics.trace("MEMORY", "Error", err.message);
            return { added: [], updated: [], deleted: [], clarifications: [], noChange: 0 };
        } finally {
            this.processingLock = false;
        }
    }

    // ─── Step 1: Fact Extraction (LLM) ───────────────────────────────────────

    private async extractFacts(userMessage: string, assistantResponse: string, context?: string): Promise<ExtractedFact[]> {
        const conversation = `Kontext: ${context || 'Allgemein'}\nUser: "${userMessage}"\nAssistant: "${assistantResponse.slice(0, 500)}"`;

        try {
            const response = await chat(
                [{ role: "user", content: `Analysiere diese Konversation:\n\n${conversation}` }],
                FACT_EXTRACTION_PROMPT,
                [],
                "auto"
            );

            const text = response.content
                .filter((b) => b.type === "text")
                .map((b) => (b as any).text)
                .join("");

            // Robust JSON extraction
            const jsonStart = text.indexOf("{");
            const jsonEnd = text.lastIndexOf("}");
            if (jsonStart === -1 || jsonEnd === -1) return [];

            const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
            return (parsed.facts || []).filter(
                (f: any) => f.text && typeof f.text === "string" && f.text.length > 3
            );
        } catch (err: any) {
            console.warn(`  ⚠️ [MEMORY] Fact extraction failed: ${err.message}`);
            return [];
        }
    }

    // ─── Step 2: Get Active Facts from DB ────────────────────────────────────

    private getActiveFacts(userName: string): UserFact[] {
        const db = (this.identity as any).db;
        const rows = db
            .prepare(
                `SELECT id, user_name, fact, vector_id, category, status, created_at, updated_at
                 FROM user_facts
                 WHERE LOWER(user_name) = LOWER(?) AND status = 'ACTIVE'
                 ORDER BY updated_at DESC
                 LIMIT 50`
            )
            .all(userName) as any[];

        return rows.map((r) => ({
            id: r.id,
            userName: r.user_name,
            fact: r.fact,
            vectorId: r.vector_id,
            category: r.category,
            status: r.status,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }));
    }

    // ─── Step 3: Conflict Resolution (LLM) ──────────────────────────────────

    private async resolveConflicts(
        newFacts: ExtractedFact[],
        existingFacts: UserFact[],
        _semanticMatches: { factText: string; matches: { text: string; score: number }[] }[]
    ): Promise<ResolutionDecision[]> {
        // If no existing facts, everything is an ADD
        if (existingFacts.length === 0) {
            return newFacts.map((f) => ({
                new_fact: f.text,
                action: "ADD" as MemoryOperation,
                target_id: null,
                replacement_text: null,
                clarify_question: null,
            }));
        }

        // Build context for LLM
        const existingContext = existingFacts
            .map((f) => `  [ID: ${f.id}] "${f.fact}" (Kategorie: ${f.category || "allgemein"})`)
            .join("\n");
        const newContext = newFacts.map((f) => `  - "${f.text}" (Kategorie: ${f.category})`).join("\n");

        const prompt = `BESTEHENDES WISSEN:\n${existingContext}\n\nNEUE FAKTEN:\n${newContext}\n\nAnalysiere jeden neuen Fakt und entscheide gemäß den Regeln.`;

        try {
            const response = await chat(
                [{ role: "user", content: prompt }],
                CONFLICT_RESOLUTION_PROMPT,
                [],
                "auto"
            );

            const text = response.content
                .filter((b) => b.type === "text")
                .map((b) => (b as any).text)
                .join("");

            const jsonStart = text.indexOf("{");
            const jsonEnd = text.lastIndexOf("}");
            if (jsonStart === -1 || jsonEnd === -1) {
                // Fallback: treat all as ADD
                return newFacts.map((f) => ({
                    new_fact: f.text,
                    action: "ADD" as MemoryOperation,
                    target_id: null,
                    replacement_text: null,
                    clarify_question: null,
                }));
            }

            const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
            return (parsed.decisions || []) as ResolutionDecision[];
        } catch (err: any) {
            console.warn(`  ⚠️ [MEMORY] Conflict resolution failed: ${err.message}`);
            // Fallback: ADD everything (safe default)
            return newFacts.map((f) => ({
                new_fact: f.text,
                action: "ADD" as MemoryOperation,
                target_id: null,
                replacement_text: null,
                clarify_question: null,
            }));
        }
    }

    // ─── Step 4: Execute Decisions ────────────────────────────────────────────

    private async executeDecisions(
        userName: string,
        decisions: ResolutionDecision[],
        silentMode = false,
        source?: { chatId?: string; topicId?: string }
    ): Promise<MemoryUpdateResult> {
        const db = (this.identity as any).db;
        const result: MemoryUpdateResult = {
            added: [],
            updated: [],
            deleted: [],
            clarifications: [],
            noChange: 0,
        };

        for (const decision of decisions) {
            try {
                switch (decision.action) {
                    case "ADD": {
                        const factId = randomUUID();
                        db.prepare(
                            `INSERT INTO user_facts (id, user_name, fact, category, status, source_chat_id, source_topic_id, created_at, updated_at)
                             VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))`
                        ).run(factId, userName, decision.new_fact, decision.category || "allgemein", source?.chatId || null, source?.topicId || null);

                        // Also store in vector DB for semantic search
                        try {
                            await addVectorMemory(decision.new_fact, "user_fact", "memory_manager");
                        } catch { /* Non-critical */ }

                        result.added.push(decision.new_fact);
                        if (!silentMode) console.log(`    ✅ [ADD] "${decision.new_fact}"`);
                        break;
                    }

                    case "UPDATE": {
                        if (decision.target_id) {
                            // Mark old fact as OBSOLETE
                            db.prepare(
                                `UPDATE user_facts SET status = 'OBSOLETE', updated_at = datetime('now')
                                 WHERE id = ?`
                            ).run(decision.target_id);

                            // Insert new version
                            const factId = randomUUID();
                            const factText = decision.replacement_text || decision.new_fact;
                            db.prepare(
                                `INSERT INTO user_facts (id, user_name, fact, category, status, source_chat_id, source_topic_id, created_at, updated_at)
                                 VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))`
                            ).run(factId, userName, factText, decision.category || "allgemein", source?.chatId || null, source?.topicId || null);

                            try {
                                await addVectorMemory(factText, "user_fact", "memory_manager");
                            } catch { /* Non-critical */ }

                            result.updated.push(factText);
                            if (!silentMode) console.log(`    🔄 [UPDATE] "${factText}" (replaced ID: ${decision.target_id})`);
                        } else {
                            // No target ID → treat as ADD
                            const factId = randomUUID();
                            db.prepare(
                                `INSERT INTO user_facts (id, user_name, fact, category, status, created_at, updated_at)
                                 VALUES (?, ?, ?, ?, 'ACTIVE', datetime('now'), datetime('now'))`
                            ).run(factId, userName, decision.new_fact, "allgemein");
                            result.added.push(decision.new_fact);
                        }
                        break;
                    }

                    case "DELETE": {
                        if (decision.target_id) {
                            db.prepare(
                                `UPDATE user_facts SET status = 'OBSOLETE', updated_at = datetime('now')
                                 WHERE id = ?`
                            ).run(decision.target_id);
                            result.deleted.push(decision.new_fact);
                            if (!silentMode) console.log(`    🗑️ [DELETE] Marked as obsolete: ${decision.target_id}`);
                        }
                        break;
                    }

                    case "CLARIFY": {
                        if (silentMode) {
                            // 🧱 [V11.1] Migration Bridge: In silent mode, "CLARIFY" becomes an "ADD" with a conflict prefix
                            const factId = randomUUID();
                            const conflictText = `[MIGRATION-CONFLICT] ${decision.new_fact} (Widerspruch: ${decision.clarify_question})`;
                            db.prepare(
                                `INSERT INTO user_facts (id, user_name, fact, category, status, source_chat_id, source_topic_id, created_at, updated_at)
                                 VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))`
                            ).run(factId, userName, conflictText, "konflikt", source?.chatId || null, source?.topicId || null);
                            result.added.push(conflictText);
                            break;
                        }

                        // Mark the potentially conflicting fact as CLARIFY_PENDING
                        if (decision.target_id) {
                            db.prepare(
                                `UPDATE user_facts SET status = 'CLARIFY_PENDING', updated_at = datetime('now')
                                 WHERE id = ?`
                            ).run(decision.target_id);
                        }

                        // Get the old fact text for the clarification object
                        let oldFactText = "Unbekannt";
                        if (decision.target_id) {
                            const oldRow = db
                                .prepare(`SELECT fact FROM user_facts WHERE id = ?`)
                                .get(decision.target_id) as any;
                            if (oldRow) oldFactText = oldRow.fact;
                        }

                        result.clarifications.push({
                            question:
                                decision.clarify_question ||
                                `Ich bin unsicher: Gilt "${decision.new_fact}" zusätzlich zu "${oldFactText}", oder ersetzt es das?`,
                            oldFact: oldFactText,
                            newFact: decision.new_fact,
                        });
                        if (!silentMode) console.log(`    ❓ [CLARIFY] "${decision.new_fact}" vs. "${oldFactText}"`);
                        break;
                    }

                    case "NONE":
                    default:
                        result.noChange++;
                        break;
                }
            } catch (err: any) {
                console.error(`    ❌ [MEMORY] Decision execution failed: ${err.message}`);
            }
        }

        return result;
    }

    // ─── Public Helpers ──────────────────────────────────────────────────────

    /**
     * Returns all active facts for a user (for prompt injection).
     */
    public getActiveFactsForPrompt(userName: string): string {
        const facts = this.getActiveFacts(userName);
        if (facts.length === 0) return "";

        return facts
            .map((f) => `- ${f.fact}`)
            .join("\n");
    }

    /**
     * Returns pending CLARIFY questions (for Jolie to ask the user).
     */
    public getPendingClarifications(userName: string): { question: string; factId: string }[] {
        const db = (this.identity as any).db;
        const rows = db
            .prepare(
                `SELECT id, fact FROM user_facts
                 WHERE LOWER(user_name) = LOWER(?) AND status = 'CLARIFY_PENDING'`
            )
            .all(userName) as any[];

        return rows.map((r) => ({
            question: `Ich hab mir gemerkt: "${r.fact}" – stimmt das noch? 🤔`,
            factId: r.id,
        }));
    }

    /**
     * Resolves a CLARIFY_PENDING fact after user confirmation.
     */
    public resolveClarification(factId: string, keep: boolean): void {
        const db = (this.identity as any).db;
        const newStatus = keep ? "ACTIVE" : "OBSOLETE";
        db.prepare(
            `UPDATE user_facts SET status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(newStatus, factId);
        console.log(`  🧠 [MEMORY] Clarification resolved: ${factId} → ${newStatus}`);
    }

    /**
     * Returns memory stats for the dashboard.
     */
    public getStats(): { totalFacts: number; activeFacts: number; obsoleteFacts: number; pendingClarify: number; lastUpdate: number } {
        try {
            const db = (this.identity as any).db;
            if (!db) throw new Error("Database not initialized");

            const total = (db.prepare(`SELECT COUNT(*) as c FROM user_facts`).get() as any)?.c || 0;
            const active = (db.prepare(`SELECT COUNT(*) as c FROM user_facts WHERE status = 'ACTIVE'`).get() as any)?.c || 0;
            const obsolete = (db.prepare(`SELECT COUNT(*) as c FROM user_facts WHERE status = 'OBSOLETE'`).get() as any)?.c || 0;
            const pending = (db.prepare(`SELECT COUNT(*) as c FROM user_facts WHERE status = 'CLARIFY_PENDING'`).get() as any)?.c || 0;
            
            return { 
                totalFacts: total, 
                activeFacts: active, 
                obsoleteFacts: obsolete, 
                pendingClarify: pending,
                lastUpdate: Date.now()
            };
        } catch (err: any) {
            console.error("  ⚠️ [MEMORY] Failed to fetch stats:", err.message);
            return { totalFacts: 0, activeFacts: 0, obsoleteFacts: 0, pendingClarify: 0, lastUpdate: Date.now() };
        }
    }
}
