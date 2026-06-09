import { getChatLoggerDB, getTopicName, getMigrationState, setMigrationState, logMigrationAudit } from "./chat_logger.js";
import { chat } from "./llm.js";
import { addMemory as addVectorMemory } from "./vector_store.js";
import { wikiService } from "./wiki_service.js";
import { randomUUID } from "crypto";
import Database from "better-sqlite3";
import path from "path";
import * as fs from "fs";

const BATCH_SIZE = 30; // [V13.0] Optimierte Batch-Größe für Stabilität & Speed
const MIGRATION_MODEL = "google/gemini-2.0-flash-001"; // [V13.0] Erzwungenes Qualitäts-Modell für Stabilität
const EUC_FACT_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul für eine EUC-Community.
Deine Aufgabe: Extrahiere Fakten und ordne sie permanent Personen und Objekten zu.

EXTRAKTIONS-REGELN:
1. IDENTITÄT (UID): Nutze die [UID:...] aus dem Transkript als "person_id". Der Name in [brackets] ist der "person"-Name.
2. ATTRIBUTIERUNG (WICHTIG): Schreibe den Fakt im "text"-Feld im Format: "Laut [person] [Aussage/Fakt]". Beispiel: "Laut Heinz hat das Master Pro eine 3600Wh Batterie."
3. OBJEKTE (@Tag): Identifiziere das Hauptobjekt (Wheel-Modell, Pad-Marke etc.) und erstelle ein "object_tag" (z.B. "@Inmotion-V11", "@Begode-Master").
4. KATEGORIEN: 'hardware' (Specs, Modifikationen), 'law' (Gesetze, Regeln), 'poi' (Riding Spots, Treffpunkte, Geodaten), 'event' (Termine, geplante Ausfahrten), 'person' (Profil-Infos).
5. WIKI-RELEVANZ: Setze "is_wiki_worthy" auf true für dauerhaft gültiges Wissen (Kategorie: hardware, law, poi). Setze false für transiente Events oder Umfragen.

Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"person_id": 0, "person": "...", "text": "...", "object_tag": "@...", "category": "...", "is_wiki_worthy": true}]}`;

const TIRE_KNOWLEDGE_PROMPT = `You are a technical knowledge extraction module for an international EUC Tire & Tech community.
Your goal is to build a "Product-Wiki" where each insight is attributed to a person and a specific object.

HYBRID RULES & OBJECT TAGGING:
1. IDENTITY (UID): Always use the provided [UID:...] from the transcript for the "person_id" field.
2. OBJECT TAGS: Create a permanent "object_tag" for each technical insight (e.g., "@Michelin-SC5", "@Lynx-S", "@Begode-Motor").
3. PRODUCT SPECS: Capture PSI, weight, rim compatibility and riding impressions. 

FORMAT RULES:
- person_id: The numeric UID from the transcript.
- person: The display name from the transcript.
- text: The technical fact (keep English product terms).
- object_tag: The identified product/part tag starting with @.

Respond ONLY with JSON: {"facts": [{"person_id": 0, "person": "...", "text": "...", "object_tag": "@...", "category": "..."}]}`;

export class MigrationService {
    private static instance: MigrationService;
    private isRunning: boolean = false;

    private constructor() {
        this.ensureTableExists();
        this.ensureErrorTableExists();
    }

    public static getInstance(): MigrationService {
        if (!MigrationService.instance) {
            MigrationService.instance = new MigrationService();
        }
        return MigrationService.instance;
    }

    private ensureTableExists() {
        const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
        memDb.exec(`
            CREATE TABLE IF NOT EXISTS user_facts (
                id TEXT PRIMARY KEY,
                user_id INTEGER, -- [V15.2] Stable Telegram User-ID
                user_name TEXT NOT NULL,
                fact TEXT NOT NULL,
                vector_id TEXT,
                category TEXT,
                object_tag TEXT, -- [V15.2] Product/Object tag (@Michelin, @Begode...)
                status TEXT DEFAULT 'ACTIVE',
                source_chat_id TEXT,
                source_topic_id TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
        memDb.close();
    }

    private ensureErrorTableExists() {
        const db = getChatLoggerDB();
        db.exec(`
            CREATE TABLE IF NOT EXISTS migration_errors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id TEXT NOT NULL,
                topic_id TEXT NOT NULL,
                batch_start DATETIME,
                batch_end DATETIME,
                error_message TEXT,
                status TEXT DEFAULT 'PENDING_RETRY',
                retry_count INTEGER DEFAULT 0,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
    }

    private async logMigrationError(chatId: string, topicId: string, start: string, end: string, message: string) {
        const db = getChatLoggerDB();
        // Check if this specific batch already has an error entry
        const existing = db.prepare("SELECT id, retry_count FROM migration_errors WHERE chat_id = ? AND topic_id = ? AND batch_start = ? AND status = 'PENDING_RETRY'").get(chatId, topicId, start) as any;
        if (existing) {
            const newRetryCount = (existing.retry_count || 0) + 1;
            db.prepare('UPDATE migration_errors SET retry_count = ?, error_message = ?, timestamp = CURRENT_TIMESTAMP WHERE id = ?').run(newRetryCount, message, existing.id);
            return newRetryCount;
        } else {
            db.prepare('INSERT INTO migration_errors (chat_id, topic_id, batch_start, batch_end, error_message, retry_count) VALUES (?, ?, ?, ?, ?, 1)').run(chatId, topicId, start, end, message);
            return 1;
        }
    }

    /**
     * Processes a single batch of messages for each available topic in the specified channel.
     * Designed to be called periodically in the background.
     */
    public async runBatch(chatId: string, targetTopicId?: string): Promise<{ added: number; topicsProcessed: number; messagesProcessed: number }> {
        if (this.isRunning) return { added: 0, topicsProcessed: 0, messagesProcessed: 0 };
        this.isRunning = true;

        let totalAdded = 0;
        let topicsProcessed = 0;
        let totalMessagesProcessed = 0;

        try {
            const db = getChatLoggerDB();
            const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
            
            // Get all topics for this chat
            let topicQuery = `SELECT DISTINCT IFNULL(topic_id, 'general') as topic_id FROM group_logs WHERE chat_id = ? AND text NOT LIKE '[Media/Other]%'`;
            const params: any[] = [chatId];

            if (targetTopicId) {
                topicQuery += ` AND IFNULL(topic_id, 'general') = ?`;
                params.push(targetTopicId === 'general' ? null : targetTopicId);
            }

            const topics = db.prepare(topicQuery).all(...params) as any[];

            let loopCounter = 0;
            for (const topicRow of topics) {
                loopCounter++;
                if (loopCounter % 50 === 0) {
                    await new Promise(r => setTimeout(r, 10)); // Breathe!
                }

                const topicId = topicRow.topic_id || "general";
                const topicName = getTopicName(chatId, topicId) || (topicId === "general" ? "General / small talk" : `Thema ${topicId}`);
                const lastProcessed = getMigrationState(chatId, topicId);

                // [V16.3] Support global anchor date 2024-01-01
                const ANCHOR_DATE = '2024-01-01T00:00:00.000Z';

                // [V15.2] Fetch with user_id for identity continuity
                // [V18.0] Index-friendly split: Avoid OR conditions to utilize composite index
                const isGeneral = topicId === "general";
                
                const query = lastProcessed
                    ? (isGeneral 
                        ? `SELECT user_id, user_name, text, timestamp FROM group_logs WHERE chat_id = ? AND topic_id IS NULL AND text NOT LIKE '[Media/Other]%' AND timestamp > ? ORDER BY timestamp ASC LIMIT ?`
                        : `SELECT user_id, user_name, text, timestamp FROM group_logs WHERE chat_id = ? AND topic_id = ? AND text NOT LIKE '[Media/Other]%' AND timestamp > ? ORDER BY timestamp ASC LIMIT ?`)
                    : (isGeneral
                        ? `SELECT user_id, user_name, text, timestamp FROM group_logs WHERE chat_id = ? AND topic_id IS NULL AND text NOT LIKE '[Media/Other]%' AND timestamp >= ? ORDER BY timestamp ASC LIMIT ?`
                        : `SELECT user_id, user_name, text, timestamp FROM group_logs WHERE chat_id = ? AND topic_id = ? AND text NOT LIKE '[Media/Other]%' AND timestamp >= ? ORDER BY timestamp ASC LIMIT ?`);

                const queryParams = lastProcessed 
                    ? (isGeneral ? [chatId, lastProcessed, BATCH_SIZE] : [chatId, topicId, lastProcessed, BATCH_SIZE])
                    : (isGeneral ? [chatId, ANCHOR_DATE, BATCH_SIZE] : [chatId, topicId, ANCHOR_DATE, BATCH_SIZE]);
                
                const messages = db.prepare(query).all(...queryParams) as any[];

                // [V17.5 FIX] Avoid Stall on Media-Only Blocks
                if (messages.length === 0) {
                    const anyQuery = lastProcessed
                        ? (isGeneral
                            ? `SELECT MAX(timestamp) as last_ts FROM group_logs WHERE chat_id = ? AND topic_id IS NULL AND timestamp > ?`
                            : `SELECT MAX(timestamp) as last_ts FROM group_logs WHERE chat_id = ? AND topic_id = ? AND timestamp > ?`)
                        : (isGeneral
                            ? `SELECT MAX(timestamp) as last_ts FROM group_logs WHERE chat_id = ? AND topic_id IS NULL AND timestamp >= ?`
                            : `SELECT MAX(timestamp) as last_ts FROM group_logs WHERE chat_id = ? AND topic_id = ? AND timestamp >= ?`);
                    
                    const anyParams = lastProcessed 
                        ? (isGeneral ? [chatId, lastProcessed] : [chatId, topicId, lastProcessed])
                        : (isGeneral ? [chatId, ANCHOR_DATE] : [chatId, topicId, ANCHOR_DATE]);
                    
                    const anyResult = db.prepare(anyQuery).get(...anyParams) as { last_ts: string | null };
                    
                    if (anyResult && anyResult.last_ts) {
                        console.log(`  ⏩ [MIGRATION] Jumping over media-only block for ${topicName} (Timestamp -> ${anyResult.last_ts})`);
                        setMigrationState(chatId, topicId, anyResult.last_ts);
                        topicsProcessed++;
                    }
                    continue;
                }
                totalMessagesProcessed += messages.length;

                // Process batch (Include UID mapping for fact attribution)
                const transcript = messages.map(m => `[UID:${m.user_id}] [${m.user_name}]: ${m.text}`).join("\n");
                const batchEnd = messages[messages.length - 1].timestamp;
                const batchStart = messages[0].timestamp;

                try {
                    // [V14.0] Prompt selection based on channel focus
                    const activePrompt = chatId === "-1001902304481" ? TIRE_KNOWLEDGE_PROMPT : EUC_FACT_PROMPT;
                    const contextPrefix = chatId === "-1001902304481" 
                        ? "Analysiere dieses TECHNISCHE Chat-Transkript (International/English) für die Reifendatenbank:" 
                        : `Analysiere dieses Chat-Transkript aus dem Bereich "${topicName}" der EUC-Community:`;

                    // Call LLM for fact extraction (Uses budget-aware 'chat' function)
                    const response = await chat(
                        [{ role: "user", content: `${contextPrefix}\n\n${transcript}` }],
                        activePrompt,
                        [],
                        MIGRATION_MODEL // Force high-quality model
                    );

                    const text = response.content
                        .filter((b) => b.type === "text")
                        .map((b) => (b as any).text)
                        .join("");

                    // Robust JSON extraction
                    const jsonStart = text.indexOf("{");
                    const jsonEnd = text.lastIndexOf("}");
                    if (jsonStart !== -1 && jsonEnd !== -1) {
                        const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
                        const facts = (parsed.facts || []).filter(
                            (f: any) => f.text && typeof f.text === "string" && f.text.length > 5 && f.person
                        );

                        // [V15.6] Military-Grade Identity Resolution & Anti-Drift (Strict Regex)
                        // Build a map of valid users in THIS specific batch for verification
                        const validUserMap = new Map<string, string>(); // user_name.lowercase -> user_id
                        const nameOnlyUsers = new Set<string>(); // [V17.2] Track users with no user_id
                        messages.forEach(m => {
                            if (m.user_id && /^\d{7,15}$/.test(m.user_id.toString())) {
                                validUserMap.set(m.user_name.toLowerCase(), m.user_id.toString());
                            } else if (m.user_name) {
                                nameOnlyUsers.add(m.user_name.toLowerCase());
                            }
                        });

                        const currentBatchIds = new Set(messages.map(m => m.user_id?.toString()));

                        for (const fact of facts) {
                            const factId = randomUUID();
                            let targetUid: string | null = null;
                            const rawId = (fact.person_id || "").toString().trim();
                            
                            // Check if the LLM provided ID is already a valid long NUMERIC Telegram ID in our batch
                            if (/^\d{7,15}$/.test(rawId) && currentBatchIds.has(rawId)) {
                                targetUid = rawId;
                            } else {
                                // Fallback 1: Name-based lookup in our validated batch map
                                targetUid = validUserMap.get(fact.person.toLowerCase()) || null;
                            }

                            // [V17.2] Fallback 2: If no user_id exists in batch but user_name matches,
                            // store with NAME: prefix for later UID reconciliation
                            if (!targetUid && fact.person && nameOnlyUsers.has(fact.person.toLowerCase())) {
                                targetUid = `NAME:${fact.person}`;
                            }

                            if (!targetUid) {
                                console.warn(`   ⚠️ [IDENTITY BLOCK] Corrupt ID detected: '${rawId}' for '${fact.person}'. Fact dropped to preserve DB integrity.`);
                                continue; 
                            }

                            memDb.prepare(`
                                INSERT INTO user_facts (id, user_id, user_name, fact, category, object_tag, status, source_chat_id, source_topic_id, created_at, updated_at)
                                VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))
                            `).run(factId, targetUid.toString(), fact.person, fact.text, fact.category || "sonstiges", fact.object_tag || null, chatId, topicId.toString());

                            try {
                                await addVectorMemory(fact.text, "user_fact", "migration_service_v1");
                            } catch {}

                            // [V16.0] Wiki Export-Logic
                            if (fact.is_wiki_worthy) {
                                let subject = "Legal_and_Regulations";
                                if (fact.category === "hardware" && fact.object_tag) {
                                    subject = fact.object_tag.replace("@", "");
                                } else if (fact.category === "poi") {
                                    subject = "Orte_und_POIs";
                                }
                                await wikiService.appendFact(subject, fact.person, fact.text, fact.category);
                            }

                            totalAdded++;
                        }

                        // Audit & Checkpoint (Outside fact loop, inside batch success block)
                        logMigrationAudit({
                            chat_id: chatId,
                            topic_id: topicId,
                            batch_start: batchStart,
                            batch_end: batchEnd,
                            model_id: response.modelId,
                            added: facts.length,
                            updated: 0,
                            deleted: 0,
                            conflicted: 0
                        });
                        
                        setMigrationState(chatId, topicId, batchEnd);
                        topicsProcessed++;
                    } else {
                        // [V16.2] Self-Healing: JSON missing - track and skip if stuck
                        console.warn(`  ⚠️ [MIGRATION] Batch for ${topicName} had no valid JSON.`);
                        const retries = await this.logMigrationError(chatId, topicId, batchStart, batchEnd, "No valid JSON found in LLM response");
                        if (retries >= 3) {
                            console.error(`  🔥 [CRITICAL] Batch at ${batchStart} failed 3 times (No JSON). SKIPPING.`);
                            getChatLoggerDB().prepare("UPDATE migration_errors SET status = 'SKIPPED' WHERE chat_id = ? AND topic_id = ? AND batch_start = ?").run(chatId, topicId, batchStart);
                            setMigrationState(chatId, topicId, new Date(new Date(batchEnd).getTime() + 1000).toISOString());
                        }
                    }
                } catch (llmErr: any) {
                    // [V16.2] Self-Healing: Error (Parse/Network) - track and skip if stuck
                    console.error(`  ⚠️ [MIGRATION] Batch failed for ${topicName}:`, llmErr.message);
                    const retries = await this.logMigrationError(chatId, topicId, batchStart, batchEnd, llmErr.message);
                    if (retries >= 3) {
                        console.error(`  🔥 [CRITICAL] Batch at ${batchStart} failed 3 times (Error). SKIPPING.`);
                        getChatLoggerDB().prepare("UPDATE migration_errors SET status = 'SKIPPED' WHERE chat_id = ? AND topic_id = ? AND batch_start = ?").run(chatId, topicId, batchStart);
                        setMigrationState(chatId, topicId, new Date(new Date(batchEnd).getTime() + 1000).toISOString());
                    }
                }
            }

            memDb.close();
            return { added: totalAdded, topicsProcessed, messagesProcessed: totalMessagesProcessed };

        } catch (error: any) {
            console.error("❌ [MIGRATION] Fatal batch error:", error.message);
            return { added: 0, topicsProcessed: 0, messagesProcessed: 0 };
        } finally {
            this.isRunning = false;
        }
    }
}
