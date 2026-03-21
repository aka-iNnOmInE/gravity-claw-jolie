import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";
import { diagnostics } from "../src/diagnostics.js";
import * as fs from "fs";
import * as path from "path";

async function runDiagnostic() {
    console.log("=== 🔍 Jolie Forensic Diagnostic ===");

    // 1. Process Audit
    const audit = diagnostics.getProcessAudit();
    console.log(`Processes: ${audit.count} node.exe found. PIDs: ${audit.pids.join(", ")}`);

    // 2. Lock File Check
    const lockPath = path.join(process.cwd(), "save", "bot.lock");
    if (fs.existsSync(lockPath)) {
        const lock = JSON.parse(fs.readFileSync(lockPath, "utf-8"));
        console.log(`Lock File: Active PID: ${lock.pid}, Last Heartbeat: ${new Date(lock.heartbeat).toISOString()}`);
    } else {
        console.log("Lock File: MISSING");
    }

    // 3. Bot API Test (The "Jolie" identity)
    if (config.telegramBotToken) {
        console.log("\nTesting Bot API identity (Jolie)...");
        const botClient = new TelegramClient(new StringSession(""), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
        try {
            await botClient.start({ botAuthToken: config.telegramBotToken });
            const me = await botClient.getMe();
            console.log(`✅ Bot Identity Authenticated: @${(me as any).username}`);
            
            const targetId = Array.from(config.allowedUserIds)[0];
            if (targetId) {
                console.log(`Sending test message to ${targetId}...`);
                await botClient.sendMessage(targetId, { message: "🔍 [Diagnostic] Jolie Bot API ist online und bereit." });
                console.log("✅ Diagnostic message sent via Bot API.");
            }
        } catch (err: any) {
            console.error(`❌ Bot API Test failed: ${err.message}`);
        }
    } else {
        console.log("⚠️ NO BOT_TOKEN found in config.");
    }

    // 4. Userbot Test (The "Heinz" identity monitoring groups)
    console.log("\nTesting Userbot identity...");
    const userClient = new TelegramClient(new StringSession(config.telegramSession), config.telegramApiId, config.telegramApiHash, { connectionRetries: 5 });
    try {
        await userClient.connect();
        const me = await userClient.getMe();
        console.log(`✅ Userbot Identity Authenticated: ${(me as any).firstName}`);
    } catch (err: any) {
        console.error(`❌ Userbot Test failed: ${err.message}`);
    }

    console.log("\n=== Diagnostic Complete ===");
    process.exit(0);
}

runDiagnostic();
