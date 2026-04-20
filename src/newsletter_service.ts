import * as fs from "fs";
import * as path from "path";

const WHITELIST_FILE = path.join(process.cwd(), "save", "newsletter_whitelist.json");
const SENT_LOCK_FILE = path.join(process.cwd(), "save", "newsletter_sent.json");

export interface NewsletterRecipient {
    id: number;
    name: string;
    addedAt: string;
}

export interface NewsletterWhitelist {
    recipients: NewsletterRecipient[];
}

export interface NewsletterSentLock {
    lastSentDate: string; // YYYY-MM-DD
    lastSentAt: string;   // ISO String
}

export class NewsletterService {
    private static instance: NewsletterService;
    private constructor() {}

    public static getInstance(): NewsletterService {
        if (!NewsletterService.instance) NewsletterService.instance = new NewsletterService();
        return NewsletterService.instance;
    }

    /**
     * Retrieves the current whitelist of recipients.
     */
    public getWhitelist(): NewsletterRecipient[] {
        try {
            if (!fs.existsSync(WHITELIST_FILE)) return [];
            const data: NewsletterWhitelist = JSON.parse(fs.readFileSync(WHITELIST_FILE, "utf-8"));
            return data.recipients || [];
        } catch (err) {
            console.error("❌ [NEWSLETTER] Failed to read whitelist:", err);
            return [];
        }
    }

    /**
     * Adds a recipient to the whitelist.
     */
    public addRecipient(id: number, name: string): boolean {
        try {
            const list = this.getWhitelist();
            if (list.some(r => r.id === id)) return false;

            list.push({
                id,
                name,
                addedAt: new Date().toISOString()
            });

            fs.writeFileSync(WHITELIST_FILE, JSON.stringify({ recipients: list }, null, 2));
            console.log(`✅ [NEWSLETTER] Added ${name} (${id}) to whitelist.`);
            return true;
        } catch (err) {
            console.error("❌ [NEWSLETTER] Failed to add recipient:", err);
            return false;
        }
    }

    /**
     * Removes a recipient from the whitelist.
     */
    public removeRecipient(id: number): boolean {
        try {
            const list = this.getWhitelist();
            const newList = list.filter(r => r.id !== id);
            if (list.length === newList.length) return false;

            fs.writeFileSync(WHITELIST_FILE, JSON.stringify({ recipients: newList }, null, 2));
            console.log(`✅ [NEWSLETTER] Removed ${id} from whitelist.`);
            return true;
        } catch (err) {
            console.error("❌ [NEWSLETTER] Failed to remove recipient:", err);
            return false;
        }
    }

    /**
     * Checks if a newsletter was already sent today.
     */
    public isAlreadySentToday(): boolean {
        try {
            if (!fs.existsSync(SENT_LOCK_FILE)) return false;
            const lock: NewsletterSentLock = JSON.parse(fs.readFileSync(SENT_LOCK_FILE, "utf-8"));
            const today = new Date().toISOString().split("T")[0];
            return lock.lastSentDate === today;
        } catch (err) {
            return false;
        }
    }

    /**
     * Marks the newsletter as sent for today.
     */
    public markAsSent(): void {
        try {
            const now = new Date();
            const lock: NewsletterSentLock = {
                lastSentDate: now.toISOString().split("T")[0],
                lastSentAt: now.toISOString()
            };
            fs.writeFileSync(SENT_LOCK_FILE, JSON.stringify(lock, null, 2));
            console.log("🔒 [NEWSLETTER] Sent-lock activated for today.");
        } catch (err) {
            console.error("❌ [NEWSLETTER] Failed to set sent-lock:", err);
        }
    }
}
