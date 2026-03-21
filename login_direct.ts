import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { ConnectionTCPAbridged } from "telegram/network/connection/index.js";
import dotenv from "dotenv";
import input from "input";
import fs from "fs";

dotenv.config();

const apiId = Number(process.env.TELEGRAM_API_ID);
const apiHash = process.env.TELEGRAM_API_HASH;

async function run() {
    console.log("  🚀 Starting Direct Login Flow...");
    console.log("  🔒 Forcing WSS (Secure WebSocket) on Port 443...");

    const stringSession = new StringSession("");
    // Try DC 2 (Production) on Port 443
    stringSession.setDC(2, "149.154.167.51", 443);

    const client = new TelegramClient(
        stringSession,
        apiId || 0,
        apiHash || "",
        {
            connectionRetries: 10,
            useIPV6: false,
            deviceModel: "Direct-Login-Tool",
            // Use Abridged connection which is often more compatible for fresh logins
            connection: ConnectionTCPAbridged,
        } as any
    );

    await client.start({
        phoneNumber: async () => await input.text("📱 Enter your phone number: "),
        password: async () => await input.text("🔑 Enter 2FA password: "),
        phoneCode: async () => await input.text("📩 Enter the code: "),
        onError: (err) => console.log("❌ Error:", err),
    });

    const savedSession = client.session.save() as unknown as string;
    console.log("\n  ✅ SUCCESS! New Session String:\n");
    console.log(savedSession);
    
    if (!fs.existsSync("save")) fs.mkdirSync("save");
    fs.writeFileSync("save/session_string.txt", savedSession);
    
    console.log("  👋 Done. You can now copy this to your .env file.");
    process.exit(0);
}

run().catch(err => {
    console.error("❌ Fatal Login Error:", err);
    process.exit(1);
});
