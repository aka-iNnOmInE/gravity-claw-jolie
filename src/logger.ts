import * as fs from "fs";
import * as path from "path";

const LOG_FILE = path.join(process.cwd(), "save", "chat.log");

export function logInteraction(data: {
    userId: number;
    userName?: string;
    role: "user" | "assistant";
    text: string;
    modelId?: string;
}) {
    try {
        const timestamp = new Date().toISOString();
        const modelInfo = data.modelId ? ` [Model: ${data.modelId}]` : "";
        const userLabel = data.userName ? `${data.userName} (${data.userId})` : data.userId;
        
        const logEntry = `[${timestamp}] [${userLabel}] [${data.role.toUpperCase()}]${modelInfo}\nText: ${data.text}\n${"-".repeat(50)}\n`;
        
        fs.appendFileSync(LOG_FILE, logEntry, "utf-8");
    } catch (error) {
        console.error("❌ Failed to write to chat.log:", error);
    }
}

export function getLogSize(): string {
    try {
        if (!fs.existsSync(LOG_FILE)) return "0 B";
        const stats = fs.statSync(LOG_FILE);
        const bytes = stats.size;
        
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    } catch (error) {
        return "Unknown";
    }
}
