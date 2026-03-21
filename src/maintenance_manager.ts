import { TelegramClient, Api } from "telegram";
import { Server } from "socket.io";
import { emitDashUpdate } from "./dash-events.js";
import { modelsManager } from "./models_manager.js";
import { getOpenRouterAnalytics } from "./tools/manage-models.js";
import { config } from "./config.js";
import * as fs from "fs";
import * as path from "path";

export class MaintenanceManager {
    private static instance: MaintenanceManager;
    private client: TelegramClient | null = null;
    private io: Server | null = null;
    private startupTime: number = Math.floor(Date.now() / 1000);
    private lastLatencyMs: number = -1;
    private lastCreditSync: number = 0;
    private isStarted: boolean = false;
    private channels: any[] = [];

    private constructor() {}

    public static getInstance(): MaintenanceManager {
        if (!MaintenanceManager.instance) {
            MaintenanceManager.instance = new MaintenanceManager();
        }
        return MaintenanceManager.instance;
    }

    public start(client: TelegramClient, io?: Server, channels?: any[]) {
        this.client = client;
        if (io) this.io = io;
        if (channels) this.channels = channels;

        if (this.isStarted) return;
        this.isStarted = true;

        console.log("  🛠️ [MAINTENANCE] Manager started.");

        // 🟢 5s Loop: Fast Dashboard Updates (Credits, Skills, Status)
        setInterval(() => this.fastUpdate(), 5000);

        // 🟠 30s Loop: Connectivity & Latency
        setInterval(() => this.connectivityCheck(), 30000);

        // 🔴 5m Loop: Credit Sync
        setInterval(() => this.creditSync(), 5 * 60 * 1000);
    }

    private async fastUpdate() {
        const bestModel = modelsManager.getBestModel();
        const modelInfo = modelsManager.getModelInfo(bestModel);
        const skills = this.getSkills();
        
        let integrity = "Exzellent";
        if (skills.length === 0) integrity = "Warnung: Keine Skills geladen";
        else if (skills.length < 3) integrity = "OK (Eingeschränkt)";

        emitDashUpdate({
            skills,
            integrity,
            channels: this.channels,
            credits: modelsManager.getCredits(),
            activeModel: bestModel,
            activeModelPrices: modelInfo ? { input: modelInfo.inputPrice || 0, output: modelInfo.outputPrice || 0 } : undefined,
            uptime: Math.floor(Date.now() / 1000) - this.startupTime,
            latency: this.lastLatencyMs
        });

        if (this.io) {
            this.io.emit("system_status", { 
                telegramOnline: this.client && this.client.connected 
            });
        }
    }

    private async connectivityCheck() {
        if (!this.client || !this.client.connected) {
            this.lastLatencyMs = -1;
            return;
        }

        const start = Date.now();
        try {
            await this.client.invoke(new Api.help.GetConfig());
            this.lastLatencyMs = Date.now() - start;
        } catch (e) {
            this.lastLatencyMs = -1;
        }
    }

    private async creditSync() {
        try {
            await getOpenRouterAnalytics.execute({});
            this.lastCreditSync = Date.now();
            console.log("  💰 [MAINTENANCE] Credits synchronized.");
        } catch (e) {
            console.error("  ⚠️ [MAINTENANCE] Credit sync failed:", e);
        }
    }

    private getSkills(): string[] {
        const SKILLS_DIR = path.join(process.cwd(), ".agents", "skills");
        if (!fs.existsSync(SKILLS_DIR)) return [];
        return fs.readdirSync(SKILLS_DIR)
            .filter(f => f.endsWith(".md") && f !== "SKILL_TEMPLATE.md")
            .map(f => f.replace(".md", "").replace(/_/g, " "));
    }
}
