import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

const TARGET_ID = "-1001902304481";

async function listTopics() {
    console.log("🔍 [TOPICS] Auditing forum structure for Tire Chat...");
    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();

    try {
        const result = await client.invoke(
            new Api.channels.GetForumTopics({
                channel: TARGET_ID,
                limit: 100
            })
        );

        console.log(`\n📂 Found ${result.topics.length} Topics:`);
        for (const topic of result.topics) {
            const t = topic as any;
            console.log(`   - [ID: ${t.id}] ${t.title}`);
        }
    } catch (e) {
        console.error("🔥 Could not fetch topics. Channel might not be recognized as a Forum by this API call yet:", e);
    }

    await client.disconnect();
}

listTopics().catch(console.error);
