import * as fs from "fs";
import * as path from "path";
import { HistoryService } from "./history_service.js";
import { SummaryService, type FactualSummary } from "./summary_service.js";
import { config } from "./config.js";
import { TelegramClient } from "telegram";

const STAGE_FILE = path.join(process.cwd(), "save", "newsletter_stage.json");

export interface NewsletterStage {
    anchorTime: string; // ISO string of the 06:00 anchor
    generatedAt: string;
    summaries: FactualSummary[];
}

/**
 * NewsletterStager: Handles Phase 1 (Data Catchup) and Phase 2 (Factual Summarization).
 * Anchors the 24-hour window to 06:00 AM of the current day.
 */
export class NewsletterStager {
    private static instance: NewsletterStager;
    private constructor() {}

    public static getInstance(): NewsletterStager {
        if (!NewsletterStager.instance) NewsletterStager.instance = new NewsletterStager();
        return NewsletterStager.instance;
    }

    /**
     * Prepares the newsletter data by filling history gaps and generating facts.
     * Anchored to 06:00 AM today.
     */
    public async prepare(client: TelegramClient): Promise<NewsletterStage> {
        console.log("🛠️ [STAGER] Starting Newsletter Preparation...");
        
        // 1. Calculate the 06:00 AM anchor for today
        const now = new Date();
        const anchor = new Date(now);
        anchor.setHours(6, 0, 0, 0); 
        
        // If we run this before 06:00 (unlikely in cron), anchor might be today, 
        // but for a 06:00/06:15 run, "today 06:00" is correct.
        
        console.log(`📍 [STAGER] Anchoring window to: ${anchor.toLocaleString()}`);

        // 2. Perform Gap Recovery (ensure we have the last 24h+)
        await HistoryService.getInstance().performGapRecovery(client, config.monitoredGroupIds);

        // 3. Generate Factual Summaries for the last 24h
        // Note: generateFactualSummaries currently uses "now", so we pass 24 + calculated offset
        const diffHours = (now.getTime() - anchor.getTime()) / (1000 * 60 * 60);
        const lookbackHours = 24 + diffHours; 

        console.log(`🧱 [STAGER] Summarizing last ${lookbackHours.toFixed(1)} hours (until anchor: ${anchor.toLocaleString()})...`);
        const summaries = await SummaryService.getInstance().generateFactualSummaries(lookbackHours, anchor);

        const stageData: NewsletterStage = {
            anchorTime: anchor.toISOString(),
            generatedAt: new Date().toISOString(),
            summaries
        };

        // 4. Save to cache
        fs.writeFileSync(STAGE_FILE, JSON.stringify(stageData, null, 2));
        console.log(`✅ [STAGER] Newsletter data staged in ${STAGE_FILE}`);

        return stageData;
    }

    /**
     * Returns staged data if it exists and was generated today after 05:30 AM.
     */
    public getStagedData(): NewsletterStage | null {
        try {
            if (!fs.existsSync(STAGE_FILE)) return null;
            const data: NewsletterStage = JSON.parse(fs.readFileSync(STAGE_FILE, "utf-8"));
            
            const generatedAt = new Date(data.generatedAt);
            const now = new Date();
            
            // Check if same day and generated within the last 2 hours (freshness)
            const isFresh = (now.getTime() - generatedAt.getTime()) < 2 * 60 * 60 * 1000;
            
            return isFresh ? data : null;
        } catch (e) {
            console.error("❌ [STAGER] Failed to read stage file:", e);
            return null;
        }
    }

    /**
     * Clears the stage file.
     */
    public clearStage(): void {
        if (fs.existsSync(STAGE_FILE)) fs.unlinkSync(STAGE_FILE);
    }
}
