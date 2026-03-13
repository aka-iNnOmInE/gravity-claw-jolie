import { getGoogleClient } from "../google-auth.js";

async function setup() {
    const account = process.argv[2];
    if (account !== "main" && account !== "assistant") {
        console.error("Usage: npx tsx scripts/setup-google-auth.ts [main|assistant]");
        process.exit(1);
    }

    try {
        console.log(`\n🚀 Starting Google Auth setup for: ${account.toUpperCase()}`);
        await getGoogleClient(account as "main" | "assistant");
        console.log(`\n✅ Successfully authorized ${account}.`);
    } catch (err) {
        console.error(`\n❌ Auth failed:`, err);
        process.exit(1);
    }
}

setup();
