import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { config } from "../src/config.js";

const TARGET_CHAT_ID = "-1002420417981"; // Local EUC group rides

async function auditMedia() {
    console.log("\n🔍 [MEDIA-AUDIT] Scanning for potential GeoData in images...");

    const client = new TelegramClient(
        new StringSession(config.telegramSession),
        config.telegramApiId,
        config.telegramApiHash,
        { connectionRetries: 3 }
    );
    await client.connect();
    console.log("✅ [TELEGRAM] Connected.");

    console.log("📥 Fetching last 200 messages with media...");
    
    const messages = await client.getMessages(TARGET_CHAT_ID, {
        limit: 200,
        filter: new Api.InputMessagesFilterPhotos() // Only photos first
    });

    const documents = await client.getMessages(TARGET_CHAT_ID, {
        limit: 200,
        filter: new Api.InputMessagesFilterDocument() // Also uncompressed documents
    });

    console.log(`\n📊 Stats for ${TARGET_CHAT_ID}:`);
    console.log(`   - Compressed Photos: ${messages.length} (Typically NO EXIF data)`);
    
    let imageDocs = 0;
    for (const doc of documents) {
        if (doc.media instanceof Api.MessageMediaDocument) {
            const mime = doc.media.document.mimeType;
            if (mime.startsWith("image/")) {
                imageDocs++;
            }
        }
    }
    console.log(`   - Uncompressed Image Documents: ${imageDocs} (POTENTIAL EXIF data source)`);

    if (imageDocs > 0) {
        console.log("\n💡 Result: We found uncompressed images! It makes sense to implement EXIF extraction.");
    } else {
        console.log("\n💡 Result: No uncompressed images found in this sample. Standard photos won't have GPS data.");
    }

    await client.disconnect();
}

auditMedia().catch(err => {
    console.error("🔥 Fatal:", err);
    process.exit(1);
});
