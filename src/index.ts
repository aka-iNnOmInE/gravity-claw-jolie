import { config } from "./config.js";
import { client, startClient } from "./bot.js";

// ─── Startup ────────────────────────────────────────────────────────────────

console.log(`
  ╔═══════════════════════════════════════╗
  ║         🪐 GRAVITY CLAW v0.2         ║
  ║   Lean • Secure • Fully Understood   ║
  ║        ── Userbot Edition ──         ║
  ╚═══════════════════════════════════════╝
`);

console.log(`  Model:      ${config.model}`);
console.log(`  Max iters:  ${config.maxAgentIterations}`);
console.log(`  Allowed:    ${[...config.allowedUserIds].join(", ")}`);
console.log(`  Mode:       Telegram MTProto userbot (long-polling)`);

import { cleanupOldGroupMessages } from "./chat_logger.js";
cleanupOldGroupMessages(7); // Keep last 7 days of group chat logs

console.log();

// ─── Graceful Shutdown ──────────────────────────────────────────────────────

function shutdown(signal: string) {
    console.log(`\n👋 Received ${signal}. Shutting down...`);
    client.disconnect();
    process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ─── Start Userbot & Scheduler ──────────────────────────────────────────────

import { startScheduler } from "./scheduler.js";
import { startWebServer } from "./web-server.js";

async function boot() {
    try {
        await startClient();
        startScheduler();
        startWebServer();
    } catch (err) {
        console.error("❌ Failed to start Gravity Claw:", err);
        process.exit(1);
    }
}

boot();
