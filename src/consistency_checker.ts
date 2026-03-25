import * as fs from "fs";
import * as path from "path";
import { emitDashUpdate } from "./dash-events.js";

/**
 * Service to audit Jolie's knowledge integrity.
 * Checks if memory.md and system prompts align with code reality.
 */
export class ConsistencyChecker {
    private static instance: ConsistencyChecker;

    public static getInstance() {
        if (!this.instance) this.instance = new ConsistencyChecker();
        return this.instance;
    }

    /**
     * Performs a full audit and returns a status string.
     */
    public async performAudit(): Promise<string> {
        console.log("  🧠 [AUDIT] Knowledge Integrity Audit starting...");
        let issues: string[] = [];

        try {
            // Check 1: Newsletter Time Hallucination
            const memoryPath = path.join(process.cwd(), "save", "memory.md");
            if (fs.existsSync(memoryPath)) {
                const memory = fs.readFileSync(memoryPath, "utf-8");
                if (memory.includes("8:00") || memory.includes("8 Uhr")) {
                    issues.push("Veraltete 8-Uhr Referenz in memory.md gefunden.");
                }
            }

            // Check 2: Prompt Synchronization
            const promptPath = path.join(process.cwd(), "src", "prompt.ts");
            if (fs.existsSync(promptPath)) {
                const prompt = fs.readFileSync(promptPath, "utf-8");
                if (prompt.includes("08:00") || prompt.includes("08:07")) {
                    issues.push("Veraltetes 8-Uhr Beispiel im System-Prompt gefunden.");
                }
            }

            const status = issues.length === 0 ? "Synchron" : `Divergent (${issues.length} Issues)`;
            emitDashUpdate({ consistencyCheck: status });
            return status;
        } catch (err: any) {
            console.error("❌ [AUDIT] Failed:", err.message);
            emitDashUpdate({ consistencyCheck: "Fehler" });
            return "Audit Fehlgeschlagen";
        }
    }
}
