// ─── Save Memory Tool ────────────────────────────────────────────────────────
// Jolie uses this tool to save important facts she learns during conversations.
// Dual-write: Markdown (human-readable) + SQLite vector DB (machine-searchable).

import * as fs from "fs";
import * as path from "path";
import { addMemory as addVectorMemory } from "../vector_store.js";

const SAVE_DIR = path.join(process.cwd(), "save");
const MEMORY_FILE = path.join(SAVE_DIR, "memory.md");
const USER_FILE = path.join(SAVE_DIR, "user.md");

// --- Tool Definition ---

export const saveMemoryTool = {
    name: "save_memory",
    description:
        "Save an important fact, preference, or piece of information to long-term memory. " +
        "Use this tool whenever the user tells you something important that you should remember " +
        "across conversations — for example: names of friends, preferences, facts about their life, " +
        "recurring tasks, important dates, etc. " +
        "Choose 'memory' for general facts and events, or 'user_profile' for persistent personal info about the user.",
    inputSchema: {
        type: "object",
        properties: {
            note: {
                type: "string",
                description: "The fact or information to save. Be concise but complete. Example: 'Tom ist Vegetarier und mag keine Meeresfrüchte.'",
            },
            section: {
                type: "string",
                enum: ["memory", "user_profile"],
                description: "'memory' for general facts/events, 'user_profile' for persistent info about the user (name, preferences, friends, etc.)",
            },
        },
        required: ["note", "section"],
    },
};

// --- Execution Logic ---

export async function executeSaveMemory(args: any): Promise<string> {
    const { note, section } = args;

    if (!note || !section) {
        return "Error: Both 'note' and 'section' are required.";
    }

    const targetFile = section === "user_profile" ? USER_FILE : MEMORY_FILE;
    const date = new Date().toISOString().split("T")[0];
    const entry = `- [${date}] ${note}\n`;

    try {
        // Ensure save directory exists
        if (!fs.existsSync(SAVE_DIR)) {
            fs.mkdirSync(SAVE_DIR, { recursive: true });
        }

        // ── Write 1: Markdown (human-readable) ──
        let content = fs.existsSync(targetFile)
            ? fs.readFileSync(targetFile, "utf-8")
            : "";

        const marker = section === "user_profile" ? "## Notes" : "## Recent Context";
        const insertAt = content.indexOf(marker);

        let newContent: string;
        if (insertAt !== -1) {
            const afterMarker = content.indexOf("\n", insertAt) + 1;
            newContent = content.slice(0, afterMarker) + entry + content.slice(afterMarker);
        } else {
            newContent = content + `\n${marker}\n${entry}`;
        }

        fs.writeFileSync(targetFile, newContent, "utf-8");

        // ── Write 2: SQLite vector DB (machine-searchable) ──
        try {
            await addVectorMemory(note, section, "chat");
        } catch (vectorError: any) {
            // Don't fail the whole operation if vector store fails
            console.warn(`  ⚠️ Vector store write failed (markdown saved OK): ${vectorError.message}`);
        }

        const fileName = section === "user_profile" ? "user.md" : "memory.md";
        console.log(`  🧠 Memory saved to ${fileName} + vector DB: "${note}"`);
        return `✅ Gespeichert: "${note}"`;

    } catch (error: any) {
        console.error("❌ Failed to save memory:", error);
        return `Error saving memory: ${error.message}`;
    }
}
