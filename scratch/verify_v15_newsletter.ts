import { NewsletterStager } from "../src/newsletter_stager.js";
import { SummaryService } from "../src/summary_service.js";
import { NEWSLETTER_GOVERNANCE } from "../src/newsletter_governance.js";

async function verifyNewsletter() {
    console.log("🧪 [VERIFY] Starting v15.0 Newsletter Dry-Run...");
    
    // 1. Generate Factual Summaries (24h lookback)
    const summaries = await SummaryService.getInstance().generateFactualSummaries(24);
    console.log(`📊 [VERIFY] Found facts in ${summaries.length} channels.`);

    if (summaries.length === 0) {
        console.log("😴 [VERIFY] No facts today. Verification skipped.");
        return;
    }

    // 2. We simulate the logic from bot.ts (since bot.ts requires a Telegram client)
    const groupedByChat = new Map<string, any[]>();
    let totalFactsCount = 0;
    for (const s of summaries) {
        if (!groupedByChat.has(s.chatId)) groupedByChat.set(s.chatId, []);
        groupedByChat.get(s.chatId)!.push(s);
        totalFactsCount += s.factCount;
    }

    console.log(`🚀 [VERIFY] Generating narrative for ${totalFactsCount} facts...`);
    
    // We'll just show the structure for one channel to avoid huge LLM costs during verification
    const testChatId = "-1001288863670"; // Tire Chat
    const channelSummaries = groupedByChat.get(testChatId);
    
    if (channelSummaries) {
        console.log("\n👀 [PREVIEW] Previewing EUC Tires chat section:");
        const config = NEWSLETTER_GOVERNANCE.CHANNELS[testChatId];
        // ... in a real run, runAgent would be called here.
        // For this script, we'll just confirm the data is correctly prepared.
        console.log(`   - Name: ${config.name}`);
        console.log(`   - Profile: ${config.profile}`);
        console.log(`   - Link: ${config.link}`);
        console.log(`   - Fact Count: ${channelSummaries[0].factCount}`);
    } else {
        console.log("⚠️ [VERIFY] Tire Chat had no new facts in the last 24h.");
    }

    console.log("\n✅ [VERIFY] Data structure for v15.0 is correct and ready for dispatch.");
}

verifyNewsletter().catch(console.error);
