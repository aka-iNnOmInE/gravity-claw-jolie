
import { execSync } from "child_process";
import Database from "better-sqlite3";
import path from "path";
import * as fs from "fs";

const TIRES_CHAT_ID = "-1001902304481";

async function monitorAndQueue() {
    console.log("🕵️ [QUEUE] Monitoring EUC Tires rebuild for auto-start of RogerEUC...");
    
    while (true) {
        try {
            const db = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
            
            const total = db.prepare("SELECT COUNT(*) as cnt FROM group_logs WHERE chat_id = ?").get(TIRES_CHAT_ID).cnt;
            const stateResult = db.prepare("SELECT MAX(last_processed_timestamp) as ts FROM migration_state WHERE chat_id = ?").get(TIRES_CHAT_ID);
            const state = stateResult && stateResult.ts 
                ? db.prepare("SELECT COUNT(*) as cnt FROM group_logs WHERE chat_id = ? AND timestamp <= ?").get(TIRES_CHAT_ID, stateResult.ts).cnt 
                : 0;
            
            db.close();
            
            process.stdout.write(`\r   📊 Progress: ${state} / ${total} messages...`);
            
            if (state >= total && total > 0) {
                console.log("\n✅ [QUEUE] EUC Tires rebuild finished!");
                break;
            }
        } catch (err) {
            console.error("\n❌ [QUEUE] Error checking status:", err);
        }
        
        await new Promise(r => setTimeout(r, 60000)); // Check every minute
    }
    
    console.log("🚀 [QUEUE] Starting RogerEUC Rebuild...");
    try {
        execSync("npx tsx scripts/rebuild_rogereuc.ts", { stdio: 'inherit' });
    } catch (err) {
        console.error("❌ [QUEUE] RogerEUC Rebuild failed or interrupted.");
    }
}

monitorAndQueue();
