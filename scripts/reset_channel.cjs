const Database = require("better-sqlite3");
const path = require("path");

const targetChannel = process.argv[2];

if (!targetChannel) {
    console.error("❌ Bitte Chat-ID angeben. Nutzung: node scripts/reset_channel.cjs <chat_id>");
    process.exit(1);
}

function resetChannel(chat_id) {
    console.log(`🧹 Starte nuklearen Reset für Kanal: ${chat_id}`);

    const memDb = new Database("C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\memory.sqlite");
    const logDb = new Database("C:\\Users\\heinz\\Desktop\\Gravity Claw\\save\\group_logs.sqlite");

    // 1. Delete all facts for this channel to cleanly restart
    const deleteAll = memDb.prepare("DELETE FROM user_facts WHERE source_chat_id = ?");
    const allRes = deleteAll.run(chat_id);
    console.log(`✅ [user_facts] Gelöschte korrupte Altlasten: ${allRes.changes}`);

    // 2. Delete migration state for this channel
    const deleteState = logDb.prepare("DELETE FROM migration_state WHERE chat_id = ?");
    const stateRes = deleteState.run(chat_id);
    console.log(`✅ [migration_state] Gelöschte Checkpoints (Themen): ${stateRes.changes}`);

    memDb.close();
    logDb.close();
    console.log(`🏁 Reset für ${chat_id} abgeschlossen! Kanal ist sauber und bereit für einen frischen Neustart (Prio-Prozess).`);
}

resetChannel(targetChannel);
