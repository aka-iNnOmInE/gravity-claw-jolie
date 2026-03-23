import { TelegramClient, Api } from "telegram";
import { getOldestMessageInfo, logGroupMessage, isMessageLogged, getChatLoggerDB } from "./chat_logger.js";

const CHUNK_SIZE = 50; // Kleine Häppchen (Heinz-Prinzip) 🐢
const BATCH_SIZE = 250; // Konservative Batch-Größe pro 4h-Zyklus
const DELAY_BETWEEN_CHUNKS = 2000; // 2s Pause zwischen 50er-Häppchen

export interface BackfillStatus {
    chatId: string;
    chatTitle: string;
    oldestMsgId: number;
    targetDate: string;
    status: 'idle' | 'running' | 'completed' | 'failed';
}

/**
 * Modul E: The Chronicler.
 * Responsible for deep-diving into historical data.
 */
export class ChroniclerService {
    private static instance: ChroniclerService;
    private isBusy: boolean = false;

    private constructor() {
        this.initTable();
    }

    public static getInstance(): ChroniclerService {
        if (!ChroniclerService.instance) {
            ChroniclerService.instance = new ChroniclerService();
        }
        return ChroniclerService.instance;
    }

    private initTable() {
        const db = getChatLoggerDB();
        db.exec(`
            CREATE TABLE IF NOT EXISTS backfill_jobs (
                chat_id TEXT PRIMARY KEY,
                chat_title TEXT,
                oldest_msg_id INTEGER,
                target_date DATETIME,
                status TEXT DEFAULT 'idle'
            );
        `);
    }

    public async registerJob(chatId: string, chatTitle: string, targetDate: string) {
        const oldest = getOldestMessageInfo(chatId);
        const oldestId = oldest.msg_id ? parseInt(oldest.msg_id) : 0;
        
        const db = getChatLoggerDB();
        db.prepare(`
            INSERT INTO backfill_jobs (chat_id, chat_title, oldest_msg_id, target_date, status)
            VALUES (?, ?, ?, ?, 'idle')
            ON CONFLICT(chat_id) DO UPDATE SET
                target_date = excluded.target_date
        `).run(chatId, chatTitle, oldestId, targetDate);
        console.log(`  📜 [CHRONICLER] Job registered for ${chatTitle}: Back to ${targetDate}`);
    }

    /**
     * Executes one batch of history fetching (e.g., 2000 messages backwards).
     */
    public async runHistoricalBatch(client: TelegramClient, chatId: string): Promise<number> {
        if (this.isBusy) return 0;
        this.isBusy = true;

        const db = getChatLoggerDB();
        const job = db.prepare('SELECT * FROM backfill_jobs WHERE chat_id = ?').get(chatId) as any;
        if (!job || job.status === 'completed') {
            this.isBusy = false;
            return 0;
        }

        console.log(`  📜 [CHRONICLER] Starting historical batch for ${job.chat_title}...`);
        let currentOldestId = job.oldest_msg_id;
        let fetchedCount = 0;
        let reachedTarget = false;

        try {
            while (fetchedCount < BATCH_SIZE) {
                const messages = await client.getMessages(chatId, {
                    limit: CHUNK_SIZE,
                    offsetId: currentOldestId,
                    addOffset: 0,
                });

                if (messages.length === 0) {
                    reachedTarget = true;
                    break;
                }

                for (const msg of messages) {
                    const msgDate = new Date(msg.date * 1000);
                    if (msgDate < new Date(job.target_date)) {
                        reachedTarget = true;
                        break;
                    }

                    if (!isMessageLogged(chatId, msg.id)) {
                        const replyTo = msg.replyTo as Api.MessageReplyHeader;
                        const topicId = (replyTo && replyTo.replyToTopId) ? replyTo.replyToTopId : undefined;

                        logGroupMessage(
                            chatId,
                            job.chat_title,
                            "User",
                            msg.text || "[Media]",
                            msgDate.toISOString(),
                            msg.id,
                            topicId
                        );
                        fetchedCount++;
                    }
                    currentOldestId = msg.id;
                }

                if (reachedTarget) break;
                await new Promise(r => setTimeout(r, DELAY_BETWEEN_CHUNKS));
            }

            // Update status
            db.prepare('UPDATE backfill_jobs SET oldest_msg_id = ?, status = ? WHERE chat_id = ?')
              .run(currentOldestId, reachedTarget ? 'completed' : 'idle', chatId);

            console.log(`  ✅ [CHRONICLER] Batch finished: ${fetchedCount} messages. Oldest ID now: ${currentOldestId}`);
            if (reachedTarget) console.log(`  🏆 [CHRONICLER] Target date reached for ${job.chat_title}!`);

        } catch (err: any) {
            console.error(`  ❌ [CHRONICLER] Batch failed for ${job.chat_title}:`, err.message);
            db.prepare('UPDATE backfill_jobs SET status = "failed" WHERE chat_id = ?').run(chatId);
        } finally {
            this.isBusy = false;
        }

        return fetchedCount;
    }
}
