
import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';

async function verify() {
    console.log("🚀 Starting Comprehensive Capability Verification...");

    // 1. Group Logs Check
    const groupDbPath = path.join(process.cwd(), 'save', 'group_logs.sqlite');
    if (fs.existsSync(groupDbPath)) {
        const db = new Database(groupDbPath);
        const count = (db.prepare("SELECT COUNT(*) as count FROM group_logs").get() as any).count;
        console.log(`✅ Group Logs: ${count} messages found.`);
        const lastMsg = db.prepare("SELECT text, timestamp FROM group_logs ORDER BY id DESC LIMIT 1").get() as any;
        console.log(`📡 Last message in logs: "${lastMsg?.text?.substring(0, 50)}..." at ${lastMsg?.timestamp}`);
        db.close();
    } else {
        console.log("❌ Group Logs: Database not found.");
    }

    // 2. Vector Memory Check
    const memoryDbPath = path.join(process.cwd(), 'save', 'memory.sqlite');
    if (fs.existsSync(memoryDbPath)) {
        const db = new Database(memoryDbPath);
        const count = (db.prepare("SELECT COUNT(*) as count FROM memories").get() as any).count;
        console.log(`✅ Vector Memory: ${count} memories stored.`);
        db.close();
    } else {
        console.log("❌ Vector Memory: Database not found.");
    }

    // 3. Vision Check (Mock call with local image)
    const mediaPath = path.join(process.cwd(), 'save', 'user_screenshot.jpg');
    if (fs.existsSync(mediaPath)) {
        console.log(`✅ Vision: Test image available at ${mediaPath}.`);
    } else {
        console.log("❌ Vision: Test image not found at expected path.");
    }

    console.log("✨ Verification Script completed.");
}

verify().catch(console.error);
