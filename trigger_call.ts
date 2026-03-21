import { VoIPManager } from "./src/voip-manager.js";
import { client, startClient } from "./src/bot.js";
import * as dotenv from "dotenv";
dotenv.config();

async function testCall() {
    console.log("🚀 Starting VoIP Test...");
    const voip = VoIPManager.getInstance();
    voip.setClient(client);
    
    // We need to start the client to have an active connection
    await client.connect();
    console.log("✅ Bot connected.");
    
    const target = "6313804379"; // Heinz
    console.log(`📞 Triggering call to ${target}...`);
    const result = await voip.makeCall(target, "audio/greeting.mp3");
    console.log(`🏁 Result: ${result}`);
    process.exit(0);
}

testCall().catch(console.error);
