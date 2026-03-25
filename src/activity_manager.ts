import * as fs from "fs";
import * as path from "path";

const DIAG_LOG = path.join(process.cwd(), "save", "diagnostics.log");

export interface ActivityData {
    hour: string;
    score: number;
}

class ActivityManager {
    /**
     * Parses the last 24 hours of diagnostics logs and returns an activity score per hour.
     */
    get24hActivity(): ActivityData[] {
        try {
            if (!fs.existsSync(DIAG_LOG)) return this.getEmptyActivity();

            // For simplicity and speed (since diagnostics log can be large but not massive),
            // we read the whole file. Optimized versions would stream from the end.
            const content = fs.readFileSync(DIAG_LOG, "utf-8");
            const lines = content.split("\n");
            const now = new Date();
            const startOfRange = new Date(now.getTime() - 24 * 60 * 60 * 1000);

            // Initialize 24-hour map
            const hourlyScores = new Map<number, number>();
            for (let i = 0; i < 24; i++) {
                const h = new Date(now.getTime() - i * 60 * 60 * 1000);
                h.setMinutes(0, 0, 0);
                hourlyScores.set(h.getTime(), 0);
            }

            for (const line of lines) {
                if (!line.startsWith("[")) continue;
                const match = line.match(/^\[(202[0-9]-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]\.[0-9]{3}Z)\]/);
                if (!match) continue;

                const timestamp = new Date(match[1]);
                if (timestamp < startOfRange) continue;

                const h = new Date(timestamp);
                h.setMinutes(0, 0, 0);
                const timeKey = h.getTime();

                if (hourlyScores.has(timeKey)) {
                    let score = 1; // Base trace point
                    if (line.includes("_Trace_Call")) score += 4; // LLM Call
                    if (line.includes("ToolCall")) score += 2; // Tool Execution
                    if (line.includes("Interaction")) score += 1;
                    
                    hourlyScores.set(timeKey, (hourlyScores.get(timeKey) || 0) + score);
                }
            }

            // Convert map to sorted array
            return Array.from(hourlyScores.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([time, score]) => ({
                    hour: new Date(time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
                    score
                }));

        } catch (error) {
            console.error("❌ Failed to parse activity logs:", error);
            return this.getEmptyActivity();
        }
    }

    /**
     * Checks if the system has been "idle" (low activity) in the last 15 minutes.
     * Threshold: total activity score < 10.
     */
    isIdle(): boolean {
        try {
            if (!fs.existsSync(DIAG_LOG)) return true;

            const stats = fs.statSync(DIAG_LOG);
            const fileSize = stats.size;
            const readSize = Math.min(fileSize, 10 * 1024); // Read last 10KB

            const buffer = Buffer.alloc(readSize);
            const fd = fs.openSync(DIAG_LOG, 'r');
            fs.readSync(fd, buffer, 0, readSize, fileSize - readSize);
            fs.closeSync(fd);

            const content = buffer.toString('utf-8');
            const lines = content.split("\n");
            const now = new Date();
            const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);

            let recentScore = 0;
            // Iterate backwards for speed
            for (let i = lines.length - 1; i >= 0; i--) {
                const line = lines[i];
                if (!line || !line.trim()) continue;
                if (!line.startsWith("[")) continue;

                const match = line.match(/^\[(202[0-9]-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]\.[0-9]{3}Z)\]/);
                if (!match) continue;

                const timestamp = new Date(match[1]);
                if (timestamp < fifteenMinsAgo) break;

                let score = 1;
                if (line.includes("_Trace_Call")) score += 4;
                if (line.includes("ToolCall")) score += 2;
                if (line.includes("Interaction")) score += 1;
                
                recentScore += score;
                if (recentScore >= 10) return false; 
            }

            return recentScore < 10;
        } catch (error) {
            console.error("❌ Failed to check idle status:", error);
            return false; 
        }
    }

    private getEmptyActivity(): ActivityData[] {
        const now = new Date();
        const data: ActivityData[] = [];
        for (let i = 23; i >= 0; i--) {
            const h = new Date(now.getTime() - i * 60 * 60 * 1000);
            h.setMinutes(0, 0, 0);
            data.push({
                hour: h.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
                score: 0
            });
        }
        return data;
    }
}

export const activityManager = new ActivityManager();
