import { TelegramClient, Api } from "telegram";
import { getLastMessageInfo, logGroupMessage, isMessageLogged, saveTopicName, identifyMedia } from "./chat_logger.js";
import { emitDashUpdate } from "./dash-events.js";

const CHUNK_SIZE = 100;
const CHUNK_DELAY_MS = 500;
const MAX_LOOKBACK_HOURS = 48;

/**
 * Service to automatically detect and fill data gaps in group logs.
 * Uses the "Häppchen-Prinzip" (chunked fetching) for stability.
 */
export class HistoryService {
    private static instance: HistoryService;
    private isRecovering: boolean = false;

    private constructor() {}

    public static getInstance(): HistoryService {
        if (!HistoryService.instance) {
            HistoryService.instance = new HistoryService();
        }
        return HistoryService.instance;
    }

    /**
     * Checks all monitored groups for gaps since the last log entry and fills them.
     */
    public async performGapRecovery(client: TelegramClient, monitoredGroupIds: Set<number | string>): Promise<void> {
        if (this.isRecovering) return;
        this.isRecovering = true;

        console.log("  🔍 [HISTORY] Starting autonomous gap detection...");
        emitDashUpdate({ task: "Synchronisiere Topics & Gaps..." });

        let totalRecovered = 0;
        const now = Date.now();

        for (const chatId of monitoredGroupIds) {
            try {
                // 📂 [V11.1] Structural Intelligence: Sync Topic Names first
                await this.syncTopicNames(client, chatId);

                const lastInfo = getLastMessageInfo(chatId);
                let lastTs: number;

                if (!lastInfo.timestamp) {
                    console.log(`  ℹ️ [HISTORY] No logs for chat ${chatId}, starting initial 24h recovery.`);
                    lastTs = now - 24 * 60 * 60 * 1000;
                } else {
                    lastTs = new Date(lastInfo.timestamp).getTime();
                }
                const gapMs = now - lastTs;

                // Only recover if gap > 5 minutes AND within max lookback
                if (gapMs < 5 * 60 * 1000) continue;
                
                if (gapMs > MAX_LOOKBACK_HOURS * 60 * 60 * 1000) {
                    console.warn(`  ⚠️ [HISTORY] Gap for ${chatId} exceeds ${MAX_LOOKBACK_HOURS}h. Capping lookback.`);
                }

                console.log(`  🔄 [HISTORY] Recovering gap for ${chatId} (Last log: ${lastInfo.timestamp})`);
                
                let offsetId = 0;
                let chatRecovered = 0;
                let reachedLastKnown = false;

                while (!reachedLastKnown) {
                    const messages = await client.getMessages(chatId, {
                        limit: CHUNK_SIZE,
                        offsetId: offsetId,
                    });

                    if (messages.length === 0) break;

                    for (const msg of messages) {
                        const msgTs = msg.date * 1000;
                        
                        // Stop if we hit a message that is older or equal to our last log timestamp
                        if (msgTs <= lastTs) {
                            reachedLastKnown = true;
                            break;
                        }

                        // Use ID de-duplication
                        if (!isMessageLogged(chatId, msg.id)) {
                            // 🛡️ [V11.2] Proper sender resolution for migration quality
                            let senderName = "Unbekannt";
                            try {
                                const sender = await msg.getSender();
                                senderName = (sender as any)?.firstName 
                                    || (sender as any)?.username 
                                    || (sender as any)?.title 
                                    || "Unbekannt";
                            } catch { /* fallback to Unbekannt */ }

                            const chatTitle = (await client.getEntity(chatId) as any)?.title || "Unknown Group";
                            const text = identifyMedia(msg);
                            
                            // Extract Topic ID (Forum support)
                            const replyTo = msg.replyTo as Api.MessageReplyHeader;
                            const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

                            logGroupMessage(
                                chatId, 
                                chatTitle, 
                                senderName, 
                                text, 
                                new Date(msgTs).toISOString(), 
                                msg.id,
                                topicId
                            );
                            chatRecovered++;
                            totalRecovered++;

                        }
                        
                        offsetId = msg.id;
                    }

                    if (reachedLastKnown || messages.length < CHUNK_SIZE) break;

                    // "Häppchen-Prinzip" Pause
                    await new Promise(resolve => setTimeout(resolve, CHUNK_DELAY_MS));
                }

                if (chatRecovered > 0) {
                    console.log(`  ✅ [HISTORY] Recovered ${chatRecovered} messages for chat ${chatId}.`);
                }
            } catch (err: any) {
                console.warn(`  ❌ [HISTORY] Failed to recover chat ${chatId}:`, err.message);
            }
        }

        if (totalRecovered > 0) {
            console.log(`  ✨ [HISTORY] Autonomous recovery finished. Total messages: ${totalRecovered}`);
            emitDashUpdate({ task: `Gap Detection abgeschlossen: ${totalRecovered} Nachrichten rekonstruiert.` });
        } else {
            console.log("  ✅ [HISTORY] No data gaps found.");
            emitDashUpdate({ task: "Keine Datenlücken gefunden." });
        }

        this.isRecovering = false;
    }

    /**
     * Fetches current forum topics for a chat and saves their human-readable names.
     */
    private async syncTopicNames(client: TelegramClient, chatId: number | string): Promise<void> {
        try {
            // GetForumTopics only works for channels/supergroups with topics enabled
            const result = await client.invoke(
                new Api.channels.GetForumTopics({
                    channel: chatId,
                    limit: 100,
                })
            );

            if (result && (result as any).topics) {
                for (const topic of (result as any).topics) {
                    if (topic.title) {
                        saveTopicName(chatId, topic.id, topic.title);
                    }
                }
            }
        } catch (err: any) {
            // Silently fail if not a forum or no permissions - non-critical
            if (!err.message.includes("FORUM_NOT_ENABLED")) {
                console.warn(`  ⚠️ [HISTORY] Topic sync failed for ${chatId}:`, err.message);
            }
        }
    }
}
