import { FragmentService } from "../src/fragment_service.js";
import { DateTime } from "luxon";

/**
 * Manual preparation of fragments for the catch-up period.
 */
async function prepare() {
    console.log("🚀 Starting manual fragment preparation...");
    const service = FragmentService.getInstance();
    
    // We go back 24 hours from now and create 4-hour blocks
    const now = new Date();
    for (let i = 6; i >= 1; i--) {
        const start = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
        const end = new Date(now.getTime() - (i - 1) * 4 * 60 * 60 * 1000);
        
        console.log(`Processing block: ${start.toISOString()} to ${end.toISOString()}`);
        await service.generateFragment(start, end);
    }
    
    console.log("✅ Preparation finished.");
}

prepare().catch(err => console.error(err));
