import * as path from "path";

// [V16.1] Path Hardening for execution environments (MUST BE FIRST)
const REAL_PROJECT_ROOT = "C:/Users/heinz/Desktop/Gravity Claw";
(process as any).cwd = () => REAL_PROJECT_ROOT;
process.env.SAVE_DIR = path.join(REAL_PROJECT_ROOT, "save");

async function runFocusMigration() {
    // Dynamic import to ensure process.cwd() mock is active during module evaluation
    const { MigrationService } = await import("../src/migration_service.js");
    const { wikiService } = await import("../src/wiki_service.js");

    const chatId = "-1001323459693";
    const focusTopics = [
        { id: "52494", name: "Technical Discussions" },
        { id: "62865", name: "Pimp My Wheel" },
        { id: "52496", name: "Law & Order" },
        { id: "58762", name: "Riding Gear & Equipment" },
        { id: "64563", name: "xErace - Rennen" }
    ];

    const migrationService = MigrationService.getInstance();
    console.log(`🚀 [EUC AT] Starting Focus Migration for ${focusTopics.length} topics...`);
    console.log(`📂 Project Root: ${process.cwd()}`);

    for (const topic of focusTopics) {
        console.log(`\n📂 [TOPIC: ${topic.name}] (ID: ${topic.id})`);
        let batchCount = 0;
        let totalAdded = 0;
        
        while (true) {
            batchCount++;
            
            const result = await (migrationService as any).runBatch(chatId, topic.id);
            const attempted = result.messagesProcessed;
            totalAdded += result.added;
            
            if (attempted === 0) {
                console.log(`  ✅ [DONE] ${topic.name}. Total Facts: ${totalAdded}`);
                break;
            }

            console.log(`  🏁 Batch #${batchCount} Done: ${result.added} facts. (${attempted} messages scanned)`);
            
            // API Cooldown
            await new Promise(r => setTimeout(r, 2000));
        }
    }

    console.log("\n🎉 [EUC AT] Focus Migration COMPLETE!");
}

runFocusMigration().catch(console.error);
