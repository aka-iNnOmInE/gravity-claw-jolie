import { executeScheduledTask, startClient } from "../bot.js";
import { getTaskById } from "../scheduler.js";

async function trigger() {
    console.log("🚀 Powering up the EUC Dorfzeitung assembler...");
    try {
        await startClient();
        const task = getTaskById(17);
        if (!task) {
            console.error("❌ Task #17 not found!");
            process.exit(1);
        }
        
        console.log(`Triggering Assembler: ${task.name}`);
        // Ensure the prompt enforces the skill strictly
        const enhancedPrompt = `${task.prompt}\n\nSTRENGSTE REGELN: Nutze die "Telegram Newsletter" Skill-Vorgaben: Erzählerisch, Gruppen-Header, Vibe-Intros, generös Emojis, nur Vornamen. Keine Listen!`;
        
        await executeScheduledTask(enhancedPrompt, task.name);
        console.log("✨ Newsletter sent!");
    } catch (e) {
        console.error("❌ Trigger failed:", e);
    }
    process.exit(0);
}

trigger().catch(err => {
    console.error(err);
    process.exit(1);
});
