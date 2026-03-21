import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

const session = new StringSession(process.env.TELEGRAM_SESSION_STRING || "");
const client = new TelegramClient(session, Number(process.env.TELEGRAM_API_ID), process.env.TELEGRAM_API_HASH || "", {
    connectionRetries: 5,
});

async function runTest() {
    await client.connect();
    const targetId = 6313804379;
    const targetStr = "6313804379";
    const report: any = { results: [] };

    console.log("Testing Numeric ID...");
    try {
        const msgs = await client.getMessages(targetId, { limit: 1 });
        report.results.push({ type: "numeric", count: msgs.length, latestId: msgs[0]?.id });
    } catch (e) { report.results.push({ type: "numeric", error: e.message }); }

    console.log("Testing String ID...");
    try {
        const msgs = await client.getMessages(targetStr, { limit: 1 });
        report.results.push({ type: "string", count: msgs.length, latestId: msgs[0]?.id });
    } catch (e) { report.results.push({ type: "string", error: e.message }); }

    console.log("Testing Entity...");
    try {
        const entity = await client.getEntity(targetId);
        const msgs = await client.getMessages(entity, { limit: 1 });
        report.results.push({ type: "entity", count: msgs.length, latestId: msgs[0]?.id, entityName: (entity as any).firstName });
    } catch (e) { report.results.push({ type: "entity", error: e.message }); }

    fs.writeFileSync("save/id_test_results.json", JSON.stringify(report, null, 2));
    console.log("Results saved to save/id_test_results.json");
    await client.disconnect();
}

runTest();
