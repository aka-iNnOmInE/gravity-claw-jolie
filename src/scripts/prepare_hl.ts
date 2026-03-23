import { FragmentService } from "../fragment_service.js";

async function prepare() {
    console.log("🚀 Starting manual fragment preparation with 'Dorfzeitung' persona...");
    const service = FragmentService.getInstance();
    
    // Last 24 hours in 4-hour blocks
    const now = new Date();
    for (let i = 6; i >= 1; i--) {
        const start = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
        const end = new Date(now.getTime() - (i - 1) * 4 * 60 * 60 * 1000);
        
        console.log(`Processing block: ${start.toISOString()} to ${end.toISOString()}`);
        await service.generateFragment(start, end);
    }
    
    console.log("✅ Preparation finished.");
}

prepare().catch(err => {
    console.error(err);
    process.exit(1);
});
