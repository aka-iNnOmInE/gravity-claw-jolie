
import { runAgent } from "../src/agent.js";
import { config } from "../src/config.js";

async function testAgent() {
    console.log("🧪 testing Agent Loop Direct...");
    const userId = Array.from(config.allowedUserIds)[0];
    const chatId = userId; // Test in PM
    
    console.log(`👤 Testing as User: ${userId}`);

    try {
        const response = await runAgent(
            chatId,
            "Hallo Jolie, wie geht es dir heute?"
        );

        console.log("✅ Agent Response received:");
        console.log(JSON.stringify(response, null, 2));
    } catch (err: any) {
        console.error("❌ Agent test failed:");
        console.error(err.stack || err.message);
    }
}

testAgent().catch(console.error);
