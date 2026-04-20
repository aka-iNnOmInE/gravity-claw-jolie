import * as fs from "fs";
import * as path from "path";
import { config } from "./config.js";

export interface UserSettings {
    ttsEnabled: boolean;
    maxInputPrice?: number;  // $/1M tokens
    maxOutputPrice?: number; // $/1M tokens
    telegramSyncEnabled?: boolean;
    budgetLocked?: boolean;
    magicModeEnabled?: boolean;
    backgroundScoutingEnabled?: boolean;
    preferredVoice?: string;
    bilingualModeEnabled?: boolean;
}

const SETTINGS_FILE = path.join(process.cwd(), "save", "user_settings.json");

export const globalUserSettings: Record<number, UserSettings> = {};

export function loadSettings() {
    try {
        if (fs.existsSync(SETTINGS_FILE)) {
            const data = fs.readFileSync(SETTINGS_FILE, "utf-8");
            Object.assign(globalUserSettings, JSON.parse(data));
        }
    } catch (e) {
        console.error("❌ Failed to load settings:", e);
    }
}

export function saveSettings() {
    try {
        const dir = path.dirname(SETTINGS_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(globalUserSettings, null, 2));
    } catch (e) {
        console.error("❌ Failed to save settings:", e);
    }
}

// Initial load
loadSettings();
