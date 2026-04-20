// [V15.4] Fix: Remote execution pathing
(process as any).cwd = () => "C:\\Users\\heinz\\Desktop\\Gravity Claw";

async function main() {
    // Dynamic import to ensure process.cwd() mock is active during module evaluation
    const { MigrationService } = await import("../src/migration_service.js");
    
    const TARGET_CHANNEL = process.argv[2];
    if (!TARGET_CHANNEL) {
        console.error("❌ Bitte Kanal-ID angeben: npx tsx scripts/run_migration_loop.ts <chat_id>");
        process.exit(1);
    }

    console.log(`🚀 [CONTINUOUS MIGRATION] Starte Auto-Loop für Kanal: ${TARGET_CHANNEL}`);
    console.log(`📂 Working Directory (Mocked): ${process.cwd()}`);
    
    let grandTotal = 0;
    let iteration = 1;
    let active = true;

    while (active) {
        console.log(`\n🔄 --- Durchlauf #${iteration} ---`);
        let retryCount = 0;
        const maxRetries = 5;
        let success = false;

        while (retryCount < maxRetries && !success) {
            try {
                const result = await MigrationService.getInstance().runBatch(TARGET_CHANNEL);
                console.log(`✅ Batch-Ergebnis: ${result.added} Fakten in ${result.topicsProcessed} Topics verarbeitet.`);
                
                grandTotal += result.added;
                iteration++;
                success = true;

                // [V16.1] Fix: Nur stoppen, wenn wirklich 0 Nachrichten gefunden wurden (nicht bei bloßen Batch-Fehlern)
                if (result.messagesProcessed === 0) {
                    console.log(`\n🎉 Keine weiteren Nachrichten im Backlog gefunden. Migration für Kanal ${TARGET_CHANNEL} ist VOLLSTÄNDIG!`);
                    active = false;
                }
            } catch (e: any) {
                retryCount++;
                const isRateLimit = e.message.includes("429") || e.message.includes("Rate limit");
                const waitTime = isRateLimit ? Math.pow(2, retryCount) * 10000 : 5000;
                
                console.error(`⚠️ [RETRY ${retryCount}/${maxRetries}] Fehler im Batch-Lauf: ${e.message}`);
                
                if (retryCount >= maxRetries) {
                    console.error("🔥 Maximale Re-trys erreicht. Breche Loop ab.");
                    active = false;
                    break;
                }
                
                console.log(`⏳ Warte ${waitTime/1000}s vor nächstem Versuch...`);
                await new Promise(r => setTimeout(r, waitTime));
            }
        }

        if (active && success) {
            console.log("⏳ Pausiere für 10 Sekunden für API-Cooldown...");
            await new Promise(r => setTimeout(r, 10000));
        }
    }

    console.log(`\n🏁 [MIGRATE DONE] Insgesamt isoliert & gesichert: ${grandTotal} Fakten.`);
}

main().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
