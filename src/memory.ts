// ─── Memory & User Profile Loader ───────────────────────────────────────────

import * as fs from "fs";
import * as path from "path";

const SAVE_DIR = path.join(process.cwd(), "save");
const USER_PROFILE_FILE = path.join(SAVE_DIR, "user.md");
const MEMORY_FILE = path.join(SAVE_DIR, "memory.md");

/**
 * Load a markdown file or return a fallback string if not found.
 */
function loadMarkdownFile(filePath: string, fallback: string): string {
    try {
        if (fs.existsSync(filePath)) {
            return fs.readFileSync(filePath, "utf-8").trim();
        }
    } catch (error) {
        console.error(`❌ Failed to load ${filePath}:`, error);
    }
    return fallback;
}

/**
 * Returns the user profile from save/user.md.
 */
export function getUserProfile(): string {
    return loadMarkdownFile(USER_PROFILE_FILE, "No user profile found.");
}

/**
 * Returns the memory log from save/memory.md.
 */
export function getMemory(): string {
    return loadMarkdownFile(MEMORY_FILE, "No memory entries found.");
}

/**
 * Returns human-readable file sizes for user.md and memory.md.
 */
export function getMemorySizes(): { user: string; memory: string } {
    function readableSize(filePath: string): string {
        try {
            if (!fs.existsSync(filePath)) return "0 B";
            const bytes = fs.statSync(filePath).size;
            if (bytes < 1024) return `${bytes} B`;
            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        } catch { return "??"; }
    }
    return {
        user: readableSize(USER_PROFILE_FILE),
        memory: readableSize(MEMORY_FILE),
    };
}

/**
 * Appends a new dated note to the memory log (for future tool use).
 */
export function appendMemory(note: string): void {
    try {
        const date = new Date().toISOString().split("T")[0];
        const entry = `- [${date}] ${note}\n`;

        const content = fs.existsSync(MEMORY_FILE)
            ? fs.readFileSync(MEMORY_FILE, "utf-8")
            : "";

        // Insert after "## Recent Context" heading
        const marker = "## Recent Context";
        const insertAt = content.indexOf(marker);

        let newContent: string;
        if (insertAt !== -1) {
            const afterMarker = content.indexOf("\n", insertAt) + 1;
            newContent = content.slice(0, afterMarker) + entry + content.slice(afterMarker);
        } else {
            newContent = content + `\n## Recent Context\n${entry}`;
        }

        fs.writeFileSync(MEMORY_FILE, newContent, "utf-8");
        console.log(`  🧠 Memory updated: "${note}"`);
    } catch (error) {
        console.error("❌ Failed to append memory:", error);
    }
}
