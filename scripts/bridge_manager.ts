import * as fs from "fs";
import * as path from "path";
import { config } from "../src/config.js";

/**
 * 🌉 Bridge Manager (Agent Tool)
 * Helps me (the agent) fulfill bridge requests from the local system.
 * 
 * Usage: npx tsx scripts/bridge_manager.ts [fulfill]
 */

const requestPath = config.bridgeRequestPath;
const responsePath = config.bridgeResponsePath;

async function main() {
    const command = process.argv[2];

    if (!fs.existsSync(requestPath)) {
        console.log("📭 No pending bridge requests found.");
        return;
    }

    const request = JSON.parse(fs.readFileSync(requestPath, "utf-8"));
    console.log(`\n📬 [BRIDGE REQUEST] Found: ${request.requestId}`);
    console.log(`📅 Timestamp: ${request.timestamp}`);
    console.log(`❌ Failed Model: ${request.failedModel}`);
    console.log(`------------------------------------------------------------------------`);
    console.log(`📜 SYSTEM PROMPT:\n${request.systemPrompt}`);
    console.log(`------------------------------------------------------------------------`);
    console.log(`💬 LAST MESSAGE:\n${JSON.stringify(request.messages[request.messages.length - 1], null, 2)}`);
    console.log(`------------------------------------------------------------------------`);

    if (command === "fulfill") {
        console.log("\n💡 INSTRUCTIONS:");
        console.log("1. Copy the content above.");
        console.log("2. Use your internal LLM to generate the response.");
        console.log("3. Call this script again with the response as second argument (or use a temp file).");
        console.log("\n(Better yet, I will use a tool to write the response directly.)");
    } else {
        console.log("\nTo fulfill this, run with 'fulfill' or just use your tools to write to:");
        console.log(responsePath);
    }
}

main().catch(err => {
    console.error("🔥 Bridge Manager Error:", err);
});
