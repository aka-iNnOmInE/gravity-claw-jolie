import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { config } from "../src/config.js";
import { runAgent } from "../src/agent.js";
import Database from "better-sqlite3";

async function manualTrigger() {
    // Read refined prompt from DB
    const db = new Database("save/scheduler.sqlite");
    const task = db.prepare('SELECT prompt FROM scheduled_tasks WHERE name = ?').get('Telegram Newsletter');
    const prompt = (task as any).prompt;

    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 5 }
    );

    await client.connect();
    console.log("✅ Connected to Telegram");
    console.log("📝 Using Refined Prompt from DB:\n", prompt);

    const primaryUserId = Array.from(config.allowedUserIds)[0];
    const recipients = Array.from(config.newsletterRecipientIds).length > 0 
        ? Array.from(config.newsletterRecipientIds) 
        : [primaryUserId];

    console.log(`🚀 Executing manual newsletter for recipients: ${recipients.join(", ")}`);

    // SAFETY CHECK: Ensure NONE of the recipients are in the MONITORED_GROUP_IDS
    for (const rid of recipients) {
        if (config.monitoredGroupIds.has(rid)) {
            console.error(`🚨 FATAL SAFETY BREACH: Recipient ${rid} is in MONITORED_GROUP_IDS! Aborting.`);
            process.exit(1);
        }
    }

    const response = await runAgent(recipients[0], `[MANUAL TRIGGER: Scheduled task "Telegram Newsletter"]\n${prompt}`, undefined, primaryUserId, "ManualTrigger");

    for (const target of recipients) {
        try {
            await client.sendMessage(target, { message: response.text });
            console.log(`✅ Sent to ${target}`);
        } catch (err: any) {
            console.error(`❌ Failed to send to ${target}:`, err.message);
        }
    }

    await client.disconnect();
    db.close();
    process.exit(0);
}

manualTrigger().catch(err => {
    console.error("❌ Fatal error:", err);
    process.exit(1);
});
