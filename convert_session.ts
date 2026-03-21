// Shim for Node.js
if (typeof (global as any).self === "undefined") {
    (global as any).self = global;
}

import { StringSession } from "telegram/sessions/index.js";
import { AuthKey } from "telegram/crypto/AuthKey.js";
import fs from "fs";

async function convert() {
    console.log("🛠️ Converting Telethon session to GramJS (Native)...");
    
    if (!fs.existsSync("save/telethon_session.txt")) {
        console.error("❌ No Telethon session found");
        process.exit(1);
    }
    
    const telethonStr = fs.readFileSync("save/telethon_session.txt", "utf8").trim();
    const buffer = Buffer.from(telethonStr.slice(1), "base64");
    
    // Telethon: DC(1) | IP(4/16) | Port(2) | Key(256)
    const dcId = buffer.readUInt8(0);
    const authKeyBytes = buffer.slice(buffer.length - 256);
    
    console.log(`✅ Extracted DC ${dcId} and AuthKey successfully.`);

    const session = new StringSession("");
    // Strictly use port 443 for stability
    session.setDC(dcId, "149.154.167.91", 443);
    
    const key = new AuthKey();
    await key.setKey(authKeyBytes);
    (session as any)._authKey = key;
    
    const finalStr = session.save();
    console.log("\n🚀 Transformed GramJS Session String:\n");
    console.log(finalStr);
    
    fs.writeFileSync("save/session_string.txt", finalStr);
    console.log("\n💾 Saved to save/session_string.txt");
}

convert();
