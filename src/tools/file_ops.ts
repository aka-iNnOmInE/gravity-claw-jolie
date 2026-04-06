import * as fs from 'fs';
import * as path from 'path';
import { PermissionManager } from '../permission_manager.js';

/**
 * Tool to list directory contents within the repository.
 */
export const listRepoDirTool = {
    name: "list_repo_dir",
    description: "Listet den Inhalt eines Verzeichnisses im Gravity Claw Repository auf.",
    inputSchema: {
        type: "object",
        properties: {
            directory: { type: "string", description: "Verzeichnis (relativ zum Root, e.g. 'src/')" }
        },
        required: ["directory"]
    },
    execute: async (input: Record<string, unknown>) => {
        const { directory } = input as { directory: string };
        const fullPath = path.resolve(process.cwd(), directory);
        if (!fullPath.startsWith(process.cwd())) {
            return "❌ Zugriff verweigert: Verzeichnis liegt außerhalb des Projekts.";
        }

        const perm = PermissionManager.getInstance().getPathPermission(directory, 'read');
        if (perm === 'locked') {
            return "🛡️ Zugriff verweigert: Diese Zone ist HARD-LOCKED.";
        }

        try {
            const files = fs.readdirSync(fullPath, { withFileTypes: true });
            return files.map(f => `${f.isDirectory() ? '📁' : '📄'} ${f.name}`).join('\n');
        } catch (e: any) {
            return `❌ Fehler beim Listen: ${e.message}`;
        }
    }
};

/**
 * Tool to read a file's content within the repository.
 */
export const readRepoFileTool = {
    name: "read_repo_file",
    description: "Liest den Inhalt einer Datei im Repository.",
    inputSchema: {
        type: "object",
        properties: {
            filePath: { type: "string", description: "Pfad zur Datei (relativ zum Root)" }
        },
        required: ["filePath"]
    },
    execute: async (input: Record<string, unknown>) => {
        const { filePath } = input as { filePath: string };
        const fullPath = path.resolve(process.cwd(), filePath);
        if (!fullPath.startsWith(process.cwd())) {
            return "❌ Zugriff verweigert: Datei liegt außerhalb des Projekts.";
        }

        const perm = PermissionManager.getInstance().getPathPermission(filePath, 'read');
        if (perm === 'locked') {
            return "🛡️ Zugriff verweigert: Diese Datei ist HARD-LOCKED.";
        }

        try {
            return fs.readFileSync(fullPath, 'utf-8');
        } catch (e: any) {
            return `❌ Fehler beim Lesen: ${e.message}`;
        }
    }
};

/**
 * Tool to write or update a file within the repository.
 */
export const writeRepoFileTool = {
    name: "write_repo_file",
    description: "Schreibt Inhalt in eine Datei im Repository (Vorsicht!).",
    inputSchema: {
        type: "object",
        properties: {
            filePath: { type: "string", description: "Zielpfad (relativ zum Root)" },
            content: { type: "string", description: "Der zu schreibende Inhalt" }
        },
        required: ["filePath", "content"]
    },
    execute: async (input: Record<string, unknown>) => {
        const { filePath, content } = input as { filePath: string, content: string };
        const fullPath = path.resolve(process.cwd(), filePath);
        if (!fullPath.startsWith(process.cwd())) {
            return "❌ Zugriff verweigert: Zielpfad liegt außerhalb des Projekts.";
        }

        const perm = PermissionManager.getInstance().getPathPermission(filePath, 'write');
        
        // Note: The execution of this tool is handled by the agent loop's approval logic 
        // but we double-check here as a second layer of defense.
        if (perm === 'locked') {
            return "🔴 KRITISCHER STOPP: Diese Datei ist HARD-LOCKED und darf niemals überschrieben werden.";
        }

        try {
            const dir = path.dirname(fullPath);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(fullPath, content);
            return `✅ Datei erfolgreich geschrieben: ${filePath}`;
        } catch (e: any) {
            return `❌ Fehler beim Schreiben: ${e.message}`;
        }
    }
};

