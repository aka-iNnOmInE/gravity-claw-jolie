import * as dotenv from "dotenv";
import * as path from "path";
// [V12.5] Security & Path Normalization for Antigravity Workspace
(process as any).cwd = () => "C:\\Users\\heinz\\Desktop\\Gravity Claw";
dotenv.config({ path: path.join(process.cwd(), ".env") });

import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { getChatLoggerDB, identifyMedia } from "../src/chat_logger.js";
import * as fs from "fs";
import * as path from "path";

const TARGET_CHANNEL = "-1002420417981"; // Local EUC group rides
const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
const sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
const session = new StringSession(sessionString);

const client = new TelegramClient(session, config.telegramApiId, config.telegramApiHash, {
    connectionRetries: 5,
});

async function sweep() {
    console.log("🚀 [SWEEP] Starte Prio 2 Event-Sweep...");
    await client.connect();
    
    const db = getChatLoggerDB();
    let updated = 0;
    let checked = 0;

    console.log("📂 Lade Nachrichtenverlauf...");
    
    // Wir laden die gesamte Historie, um Polls zu finden, die wir bisher als [Media/Other] verschluckt haben.
    let offsetId = 0;
    let active = true;

    while (active) {
        const messages = await client.getMessages(TARGET_CHANNEL, {
            limit: 100,
            offsetId: offsetId,
        });

        if (messages.length === 0) break;

        for (const msg of messages) {
            checked++;
            const text = identifyMedia(msg);
            
            if (text !== "[Media/Other]") {
                // Prüfen ob wir diesen [Media/Other] Eintrag in der DB haben
                const existing = db.prepare("SELECT id, text FROM group_logs WHERE chat_id = ? AND msg_id = ?").get(TARGET_CHANNEL, msg.id.toString());
                
                if (existing && existing.text === "[Media/Other]") {
                    db.prepare("UPDATE group_logs SET text = ? WHERE id = ?").run(text, existing.id);
                    updated++;
                }
            }
            offsetId = msg.id;
        }

        process.stdout.write(`\r🔍 Gecrawlt: ${checked} | Korrigiert: ${updated}...`);
        if (messages.length < 100) break;
    }

    console.log(`\n\n✅ [SWEEP] Fertig. ${updated} Einträge wurden mit Event/Poll-Details angereichert.`);
    
    console.log("♻️ [RESET] Setze Migrations-Status für Prio 2 zurück, um Re-Scan zu triggern...");
    db.prepare("DELETE FROM migration_state WHERE chat_id = ?").run(TARGET_CHANNEL);
    
    await client.disconnect();
    process.exit(0);
}

sweep().catch(err => {
    console.error("❌ Sweep fehlgeschlagen:", err);
    process.exit(1);
});
