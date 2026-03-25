import { newsletter_pipeline } from "./newsletter_pipeline.js"; // This might not be exported
// Actually, I'll just manually call the stager
import { NewsletterStager } from "../newsletter_stager.js";
import { client, startClient } from "../bot.js";

async function test() {
    console.log("🧪 Testing Newsletter Stager...");
    await startClient();
    const stager = NewsletterStager.getInstance();
    await stager.prepare(client);
    
    const data = stager.getStagedData();
    if (data) {
        console.log("✅ Staged data retrieved successfully.");
        console.log(`   - Anchor: ${data.anchorTime}`);
        console.log(`   - Summaries: ${data.summaries.length}`);
    } else {
        console.error("❌ Failed to retrieve staged data.");
    }
    process.exit(0);
}

test().catch(console.error);
