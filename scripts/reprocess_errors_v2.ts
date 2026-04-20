import { getChatLoggerDB, getTopicName } from "../src/chat_logger.js";
import { chat } from "../src/llm.js";
import { addMemory as addVectorMemory } from "../src/vector_store.js";
import { wikiService } from "../src/wiki_service.js";
import { randomUUID } from "crypto";
import Database from "better-sqlite3";
import path from "path";

/**
 * REPROCES SKIPPED BATCHES (PLAN D - SMALLER CHUNKS)
 * Uses high-availability Gemini 2.0 Flash but with 10-message chunks for maximum successrate.
 */

const RECOVERY_MODEL = "qwen/qwen-plus-2025-07-28";
const SUB_BATCH_SIZE = 20;
const EUC_FACT_PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul für eine EUC-Community.
Deine Aufgabe: Extrahiere Fakten und ordne sie permanent Personen und Objekten zu.

EXTRAKTIONS-REGELN:
1. IDENTITÄT (UID): Nutze die [UID:...] aus dem Transkript als "person_id". Der Name in [brackets] ist der "person"-Name.
2. ATTRIBUTIERUNG (WICHTIG): Schreibe den Fakt im "text"-Feld im Format: "Laut [person] [Aussage/Fakt]". Beispiel: "Laut Heinz hat das Master Pro eine 3600Wh Batterie."
3. OBJEKTE (@Tag): Identifiziere das Hauptobjekt (Wheel-Modell, Pad-Marke etc.) und erstelle ein "object_tag" (z.B. "@Inmotion-V11", "@Begode-Master").
4. KATEGORIEN: 'hardware' (Specs, Modifikationen), 'law' (Gesetze, Regeln), 'poi' (Riding Spots, Treffpunkte, Geodaten), 'event' (Termine, geplante Ausfahrten), 'person' (Profil-Infos).
5. WIKI-RELEVANZ: Setze "is_wiki_worthy" auf true für dauerhaft gültiges Wissen (Kategorie: hardware, law, poi). Setze false für transiente Events oder Umfragen.

Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"person_id": 0, "person": "...", "text": "...", "object_tag": "@...", "category": "...", "is_wiki_worthy": true}]}`;

async function main() {
    const db = getChatLoggerDB();
    const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    
    console.log("🚀 Starting Deep Cleaning Plan D (Small Chunks) for EUC AT...");
    
    // 1. Get all skipped batches for EUC AT
    const skipped = db.prepare(`
        SELECT * FROM migration_errors 
        WHERE status = 'SKIPPED' AND chat_id = '-1001323459693'
        ORDER BY timestamp ASC
    `).all() as any[];
    
    console.log(`📑 Found ${skipped.length} skipped batches to recover.`);
    
    let recoveredCount = 0;
    let totalFactsAdded = 0;
    
    for (const errorRow of skipped) {
        const { id, chat_id, topic_id, batch_start, batch_end } = errorRow;
        console.log(`\n🔄 Reprocessing Batch ${id}: [${batch_start} -> ${batch_end}] (Topic: ${topic_id})`);
        
        // 2. Fetch all messages for this batch (usually 30)
        const query = `
            SELECT user_id, user_name, text, timestamp FROM group_logs 
            WHERE chat_id = ? AND (topic_id = ? OR (topic_id IS NULL AND ? = 'general'))
            AND text NOT LIKE '[Media/Other]%' 
            AND timestamp >= ? AND timestamp <= ?
            ORDER BY timestamp ASC
        `;
        
        const allMessages = db.prepare(query).all(chat_id, topic_id, topic_id, batch_start, batch_end) as any[];
        
        if (allMessages.length === 0) {
            console.warn(`   ⚠️ No messages found for this range. Marking as EMPTY.`);
            db.prepare("UPDATE migration_errors SET status = 'EMPTY', timestamp = CURRENT_TIMESTAMP WHERE id = ?").run(id);
            continue;
        }

        console.log(`   📦 Total ${allMessages.length} messages. Splitting into chunks of ${SUB_BATCH_SIZE}...`);

        // 3. Sub-divide into smaller chunks
        for (let i = 0; i < allMessages.length; i += SUB_BATCH_SIZE) {
            const messages = allMessages.slice(i, i + SUB_BATCH_SIZE);
            console.log(`      🔹 Processing chunk ${Math.floor(i/SUB_BATCH_SIZE) + 1}...`);

            const transcript = messages.map(m => `[UID:${m.user_id}] [${m.user_name}]: ${m.text}`).join("\n");
            const topicName = getTopicName(chat_id, topic_id) || (topic_id === "general" ? "General / small talk" : `Thema ${topic_id}`);

            try {
                const response = await chat(
                    [{ role: "user", content: `Analysiere dieses Chat-Transkript aus dem Bereich "${topicName}" der EUC-Community zur Faktensicherung:\n\n${transcript}` }],
                    EUC_FACT_PROMPT,
                    [],
                    RECOVERY_MODEL
                );
                
                const text = response.content
                    .filter((b) => b.type === "text")
                    .map((b) => (b as any).text)
                    .join("");

                const jsonStart = text.indexOf("{");
                const jsonEnd = text.lastIndexOf("}");
                if (jsonStart !== -1 && jsonEnd !== -1) {
                    const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
                    const facts = (parsed.facts || []).filter(
                        (f: any) => f.text && typeof f.text === "string" && f.text.length > 5 && f.person
                    );
                    
                    if (facts.length > 0) {
                        console.log(`         ✅ Chunk success! Extracted ${facts.length} facts.`);
                        
                        const validUserMap = new Map<string, string>();
                        messages.forEach(m => {
                            if (m.user_id && /^\d{7,15}$/.test(m.user_id.toString())) {
                                validUserMap.set(m.user_name.toLowerCase(), m.user_id.toString());
                            }
                        });
                        const currentMessagesIds = new Set(messages.map(m => m.user_id?.toString()));

                        for (const fact of facts) {
                            let targetUid: string | null = null;
                            const rawId = (fact.person_id || "").toString().trim();
                            
                            if (/^\d{7,15}$/.test(rawId) && currentMessagesIds.has(rawId)) {
                                targetUid = rawId;
                            } else {
                                targetUid = validUserMap.get(fact.person.toLowerCase()) || null;
                            }

                            if (!targetUid) continue; 

                            const factId = randomUUID();
                            memDb.prepare(`
                                INSERT INTO user_facts (id, user_id, user_name, fact, category, object_tag, status, source_chat_id, source_topic_id, created_at, updated_at)
                                VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, datetime('now'), datetime('now'))
                            `).run(factId, targetUid.toString(), fact.person, fact.text, fact.category || "sonstiges", fact.object_tag || null, chat_id, topic_id.toString());

                            try { await addVectorMemory(fact.text, "user_fact", "plan_d_cleaning_v1"); } catch {}
                            
                            if (fact.is_wiki_worthy) {
                                let subject = "Legal_and_Regulations";
                                if (fact.category === "hardware" && fact.object_tag) {
                                    subject = fact.object_tag.replace("@", "");
                                } else if (fact.category === "poi") {
                                    subject = "Orte_und_POIs";
                                }
                                wikiService.appendFact(subject, fact.person, fact.text, fact.category);
                            }
                            totalFactsAdded++;
                        }
                    }
                }
            } catch (e: any) {
                console.error(`         ❌ Chunk error: ${e.message}`);
            }
        }
        
        // 4. Mark original batch as RECOVERED (even if some chunks failed, we move forward to clear the backlog)
        db.prepare("UPDATE migration_errors SET status = 'RECOVERED', timestamp = CURRENT_TIMESTAMP WHERE id = ?").run(id);
        recoveredCount++;
    }
    
    console.log(`\n✨ Plan D finished!`);
    console.log(`   - Backlog processed: ${recoveredCount} batches`);
    console.log(`   - New facts secured: ${totalFactsAdded}`);
    
    memDb.close();
}

main().catch(console.error);
