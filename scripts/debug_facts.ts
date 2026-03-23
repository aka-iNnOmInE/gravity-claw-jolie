import { SummaryService } from "../src/summary_service.js";
import { config } from "../src/config.js";

async function debugFacts() {
    const end = new Date("2026-03-23T06:00:00Z").getTime();
    const start = end - 86400000;
    const summaryService = SummaryService.getInstance();

    const groupOrder = [
        { id: "-1001323459693", title: "RogerEUC PEV Tech Talk" },
        { id: "-1001222409549", title: "EUC AT" },
        { id: "-1002420417981", title: "Local EUC group rides" },
        { id: "-1001438901170", title: "EUC Tires & more" }
    ];

    for (const group of groupOrder) {
        const summaries = await summaryService.getGroupFacts(group.id, group.title, start, end);
        console.log(`[DEBUG] ${group.title}: ${summaries.length} topics found.`);
        summaries.forEach(s => console.log(`  - Topic: ${s.topicId}, Facts len: ${s.facts.length}`));
    }
}

debugFacts().catch(console.error);
