import * as fs from "fs";
import * as path from "path";
import { Tool } from "./index.js";

const SKILLS_DIR = path.join(process.cwd(), ".agents", "skills");

export const manageSkillsTool: Tool = {
    name: "manage_skills",
    description: "Manage Jolie's skill library (.md files in .agents/skills/). Use this to create new capabilities, list current skills, or delete outdated ones.",
    inputSchema: {
        type: "object",
        properties: {
            action: {
                type: "string",
                enum: ["create", "list", "delete"],
                description: "The action to perform."
            },
            name: {
                type: "string",
                description: "The name of the skill (filename without .md). Required for 'create' and 'delete'."
            },
            content: {
                type: "string",
                description: "The full Markdown content of the skill. Required for 'create'."
            }
        },
        required: ["action"]
    },
    execute: async (input: any) => {
        try {
            if (!fs.existsSync(SKILLS_DIR)) {
                fs.mkdirSync(SKILLS_DIR, { recursive: true });
            }

            switch (input.action) {
                case "list":
                    const files = fs.readdirSync(SKILLS_DIR).filter(f => f.endsWith(".md"));
                    return `Geladene Skills:\n${files.map(f => `- ${f}`).join("\n") || "Keine Skills gefunden."}`;

                case "create":
                    if (!input.name || !input.content) {
                        return "Fehler: Name und Content sind für 'create' erforderlich.";
                    }
                    const cleanName = input.name.toLowerCase().replace(/\s+/g, "_").replace(/\.md$/, "");
                    const filePath = path.join(SKILLS_DIR, `${cleanName}.md`);
                    fs.writeFileSync(filePath, input.content, "utf-8");
                    return `Skill '${cleanName}' wurde erfolgreich erstellt und im Repository hinterlegt. ✅`;

                case "delete":
                    if (!input.name) {
                        return "Fehler: Name ist für 'delete' erforderlich.";
                    }
                    const delPath = path.join(SKILLS_DIR, `${input.name.replace(/\.md$/, "")}.md`);
                    if (fs.existsSync(delPath)) {
                        fs.unlinkSync(delPath);
                        return `Skill '${input.name}' wurde gelöscht. 🗑️`;
                    }
                    return `Fehler: Skill '${input.name}' nicht gefunden.`;

                default:
                    return "Ungültige Aktion.";
            }
        } catch (error) {
            const msg = error instanceof Error ? error.message : "Unbekannter Fehler";
            return `Fehler bei der Skill-Verwaltung: ${msg}`;
        }
    }
};
