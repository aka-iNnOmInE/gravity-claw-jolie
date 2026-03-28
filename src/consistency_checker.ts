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

            // Check 2: Prompt Synchronization (Legacy Times)
            const promptPath = path.join(process.cwd(), "src", "prompt.ts");
            if (fs.existsSync(promptPath)) {
                const prompt = fs.readFileSync(promptPath, "utf-8");
                if (prompt.includes("08:00") || prompt.includes("08:07")) {
                    issues.push("Veraltetes 8-Uhr Beispiel im System-Prompt gefunden.");
                }
            }

            // Check 3: Name Policy Compliance (V38+ / v5.6)
            const sourceFiles = fs.readdirSync(path.join(process.cwd(), "src")).filter(f => f.endsWith(".ts"));
            for (const file of sourceFiles) {
                const content = fs.readFileSync(path.join(process.cwd(), "src", file), "utf-8");
                if (content.includes("ohne Vornamen") && file !== "consistency_checker.ts") {
                    issues.push(`Widerspruch in ${file}: 'ohne Vornamen' Instruktion gefunden.`);
                }
                if (content.includes("Himetzberger")) {
                    issues.push(`Familienname-Leck in ${file}: 'Himetzberger' Referenz gefunden.`);
                }
            }

            // Check 4: Physical Redundancy (Echo-Protection V6.0)
            const legacyFiles = ["src/scripts/newsletter_pipeline.ts", "src/fragment_service.ts", "src/scripts/old_stager.ts"];
            for (const lf of legacyFiles) {
                if (fs.existsSync(path.join(process.cwd(), lf))) {
                    issues.push(`Gouvernance-Bruch: Redundante Logik-Datei '${lf}' gefunden (Echo-Gefahr).`);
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
