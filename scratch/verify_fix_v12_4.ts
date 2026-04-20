import Database from "better-sqlite3";
import path from "path";
import { MigrationService } from "../src/migration_service.js";

async function forceVerifyMigration() {
    const dbPath = path.join(process.cwd(), "save", "group_logs.sqlite");
    const memDbPath = path.join(process.cwd(), "save", "memory.sqlite");
    const db = new Database(dbPath);
    const memDb = new Database(memDbPath);

    const chatId = "-1001323459693"; // EUC AT

    // 1. Get initial fact count
    const initialFacts = memDb.prepare('SELECT COUNT(*) as count FROM user_facts').get().count;
    console.log(`📊 Initial Facts in DB: ${initialFacts}`);

    // 2. Reset Migration State for EUC AT to allow re-scanning of historical messages
    console.log(`🧹 Resetting migration checkpoints for ${chatId}...`);
    db.prepare('DELETE FROM migration_state WHERE chat_id = ?').run(chatId);

    // 3. Run a significant extraction batch (Manual Force)
    console.log("🧠 Starting Manual Force Extraction Batch...");
    const migration = MigrationService.getInstance();
    
    // We run it a few times to process multiple topics/batches
    let totalAdded = 0;
    for (let i = 0; i < 3; i++) {
        console.log(`  🔄 Batch ${i+1}/3...`);
        const result = await migration.runBatch(chatId);
        totalAdded += result.added;
        console.log(`  ✅ Added ${result.added} Fakten in diesem Batch.`);
    }

    // 4. Verification
    const finalFacts = memDb.prepare('SELECT COUNT(*) as count FROM user_facts').get().count;
    console.log(`\n🏁 FINAL VERIFICATION:`);
    console.log(`📈 Facts Before: ${initialFacts}`);
    console.log(`📉 Facts After:  ${finalFacts}`);
    console.log(`✨ Delta:        ${finalFacts - initialFacts}`);

    db.close();
    memDb.close();
}

forceVerifyMigration().catch(err => console.error("❌ Force Verification Failed:", err));
