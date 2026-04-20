import Database from "better-sqlite3";
import path from "path";
import { MemoryManager } from "../src/memory_manager.js";

async function cleanup() {
    console.log("🚀 [CLEANUP] Starting semantic memory integrity pass...");
    
    const db = new Database(path.join(process.cwd(), "save", "memory.sqlite"));
    const memMgr = MemoryManager.getInstance();
    
    // Get all ACTIVE facts
    const facts = db.prepare("SELECT * FROM user_facts WHERE status = 'ACTIVE'").all() as any[];
    console.log(`📊 Found ${facts.length} active facts to audit.`);
    
    let processed = 0;
    let obsoleted = 0;
    
    // We group by user to check for internal conflicts
    const userGroups = new Map<string, any[]>();
    for (const f of facts) {
        const list = userGroups.get(f.user_name) || [];
        list.push(f);
        userGroups.set(f.user_name, list);
    }
    
    for (const [userName, userFacts] of userGroups.entries()) {
        console.log(`🔍 Auditing facts for: ${userName} (${userFacts.length} facts)`);
        
        for (let i = 0; i < userFacts.length; i++) {
            const current = userFacts[i];
            
            // 🎯 [V6.2.5] Vector-Aided Cleanup: Only check facts that are semantically similar
            // This prevents massive prompt sizes and improves resolution accuracy.
            let candidates = [];
            try {
                const { searchMemories } = await import("../src/vector_store.js");
                const results = await searchMemories(current.fact, 10);
                // Filter for results from the SAME user but a DIFFERENT fact ID
                candidates = results
                    .filter(r => r.metadata?.userName === userName && r.metadata?.factId !== current.id)
                    .map(r => ({ id: r.metadata?.factId, fact: r.text, category: r.metadata?.category }));
            } catch (e) {
                // Fallback to a small window of temporal neighbors if vector search fails
                candidates = userFacts.slice(Math.max(0, i - 5), i + 5).filter(f => f.id !== current.id);
            }

            if (candidates.length === 0) {
                processed++;
                continue;
            }
            
            // @ts-ignore
            const decisions = await memMgr.resolveConflicts(
                [{ text: current.fact, category: current.category }],
                candidates,
                []
            );
            
            for (const d of decisions) {
                if (d.action === "NONE" || d.action === "DELETE" || (d.action === "UPDATE" && d.target_id)) {
                    // Logic: If 'current' is already known (NONE) or replaced by something better/newer in others
                    // Or if current is marked for DELETE against something else
                    // For cleanup pass, we mark it OBSOLETE if it's redundant
                    if (d.action === "NONE") {
                        db.prepare("UPDATE user_facts SET status = 'OBSOLETE', updated_at = datetime('now') WHERE id = ?").run(current.id);
                        obsoleted++;
                        console.log(`  🗑️ [OBSOLETE] Redundant fact removed for ${userName}: "${current.fact}"`);
                    }
                }
            }
            
            processed++;
            if (processed % 10 === 0) console.log(`   ... processed ${processed}/${facts.length}`);
        }
    }
    
    console.log(`\n🏁 [CLEANUP] Pass complete. ${obsoleted} facts marked as obsolete.`);
    db.close();
}

cleanup().catch(console.error);
