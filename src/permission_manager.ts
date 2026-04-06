import * as fs from 'fs';
import * as path from 'path';
import { diagnostics } from './diagnostics.js';

export type PermissionLevel = 'locked' | 'manual' | 'auto';

export interface ZoneConfig {
    id: string;
    name: string;
    description: string;
    warning: string;
    level: PermissionLevel;
    paths: string[];
}

export interface PermissionConfig {
    zones: Record<string, ZoneConfig>;
    tools: Record<string, PermissionLevel>;
    globalLock: boolean;
}

const DEFAULT_CONFIG: PermissionConfig = {
    globalLock: false,
    zones: {
        zone0: {
            id: 'zone0',
            name: 'Zone 0: Core Secrets',
            description: 'Enthält API-Keys, Sessions und Credentials.',
            warning: '⚠️ KRITISCH: Zugriff erlaubt Jolie, deine Identität zu übernehmen oder Kosten zu verursachen.',
            level: 'locked',
            paths: ['.env', 'save/credentials.json', 'save/session_string.txt', 'save/telethon_session.txt', 'save/token_assistant.json', 'save/token_main.json']
        },
        zone1: {
            id: 'zone1',
            name: 'Zone 1: Source & Logic',
            description: 'Der Quellcode des Projekts (src/).',
            warning: '⚠️ HOCH: Zugriff erlaubt Jolie, ihren eigenen Programmcode zu verändern.',
            level: 'manual',
            paths: ['src/', 'package.json', 'tsconfig.json']
        },
        zone2: {
            id: 'zone2',
            name: 'Zone 2: Data & Memory',
            description: 'Datenbanken, Erinnerungen und Dokumentation.',
            warning: 'ℹ️ MITTEL: Zugriff erlaubt Jolie, Erinnerungen zu korrigieren oder das Handbuch zu pflegen.',
            level: 'manual',
            paths: ['save/memory.sqlite', 'save/chat.sqlite', 'save/audit/', 'AGENT.md', 'MASTER_CODEX.md']
        },
        zone3: {
            id: 'zone3',
            name: 'Zone 3: Sandbox & Logs',
            description: 'Temporäre Dateien und Log-Ausgaben.',
            warning: '✅ NIEDRIG: Sicherer Bereich für Datei-Operationen.',
            level: 'auto',
            paths: ['logs/', 'tmp/', 'save/audit/history/']
        }
    },
    tools: {
        'write_repo_file': 'manual',
        'read_repo_file': 'auto',
        'list_repo_dir': 'auto',
        'make_call': 'manual',
        'send_telegram_message': 'manual'
    }
};

/** 🎭 Risk Metadata for Smart-Warnings */
export const TOOL_RISK_METADATA: Record<string, { risk: string; consequence: string }> = {
    'send_telegram_message': {
        risk: 'Datenweitergabe nach außen.',
        consequence: 'Informationen könnten an unbefugte Dritte gelangen.'
    },
    'write_repo_file': {
        risk: 'Programmcode-Manipulation.',
        consequence: 'Mein Verhalten könnte sich unvorhersehbar ändern.'
    },
    'make_call': {
        risk: 'Kosten & Identitäts-Nutzung.',
        consequence: 'Anrufe in deinem Namen könnten getätigt werden.'
    },
    'google_calendar_add': {
        risk: 'Termin-Manipulation.',
        consequence: 'Dein Zeitplan könnte sabotiert werden.'
    },
    'google_calendar_list': {
        risk: 'Privatsphäre-Verlust.',
        consequence: 'Private Termine und Standorte werden für mich sichtbar.'
    }
};

export class PermissionManager {
    private static instance: PermissionManager;
    private configPath = path.join(process.cwd(), 'save', 'permissions_config.json');
    private config: PermissionConfig = DEFAULT_CONFIG;

    private constructor() {
        this.load();
    }

    public static getInstance(): PermissionManager {
        if (!PermissionManager.instance) {
            PermissionManager.instance = new PermissionManager();
        }
        return PermissionManager.instance;
    }

    private load() {
        if (fs.existsSync(this.configPath)) {
            try {
                const saved = JSON.parse(fs.readFileSync(this.configPath, 'utf-8'));
                // Merge with defaults to ensure new fields are present
                this.config = { ...DEFAULT_CONFIG, ...saved };
                // Deep merge zones if needed, but simple merge is usually enough for now
                console.log("🔐 [PERMISSION] Configuration loaded.");
            } catch (e) {
                console.error("❌ [PERMISSION] Failed to load config:", e);
                this.config = DEFAULT_CONFIG;
            }
        } else {
            this.save();
        }
    }

    public save() {
        try {
            if (!fs.existsSync(path.dirname(this.configPath))) fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
            fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
            this.syncHandbook();
        } catch (e) {
            console.error("❌ [PERMISSION] Failed to save config:", e);
        }
    }

    public getConfig(): PermissionConfig {
        return this.config;
    }

    public updateZoneLevel(zoneId: string, level: PermissionLevel) {
        if (this.config.zones[zoneId]) {
            this.config.zones[zoneId].level = level;
            this.save();
            diagnostics.trace("SECURITY", "PermissionChange", `Zone ${zoneId} updated to ${level}`);
        }
    }

    public updateToolLevel(toolName: string, level: PermissionLevel) {
        this.config.tools[toolName] = level;
        this.save();
        diagnostics.trace("SECURITY", "PermissionChange", `Tool ${toolName} updated to ${level}`);
    }

    /**
     * Core validation logic for file paths.
     * Returns the required permission level for a given path and mode.
     */
    public getPathPermission(filePath: string, mode: 'read' | 'write'): PermissionLevel {
        if (this.config.globalLock) return 'locked';

        const normalizedPath = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
        
        // Find the most specific zone matching the path
        let bestLevel: PermissionLevel = mode === 'write' ? 'manual' : 'auto'; 
        let bestMatchLength = -1;

        for (const zone of Object.values(this.config.zones)) {
            for (const zonePath of zone.paths) {
                const normalizedZonePath = zonePath.replace(/^\.\//, '');
                if (normalizedPath.startsWith(normalizedZonePath)) {
                    if (normalizedZonePath.length > bestMatchLength) {
                        bestMatchLength = normalizedZonePath.length;
                        bestLevel = zone.level;
                    }
                }
            }
        }

        // Specific overrides for write mode (defaults to manual if not auto-approved)
        if (mode === 'write' && bestLevel === 'auto' && bestMatchLength === -1) {
            return 'manual';
        }

        return bestLevel;
    }

    /**
     * Synchronizes the PERMISSIONS_HANDBOOK.md for the user to read.
     */
    private syncHandbook() {
        const handbookPath = path.join(process.cwd(), 'save', 'audit', 'PERMISSIONS_HANDBOOK.md');
        let content = `# 🔐 Jolie Permissions & Governance Handbook\n\n`;
        content += `Dieses Handbuch dokumentiert alle Jolie (Gravity Claw) erteilten Freiheiten. \n`;
        content += `Letztes Update: **${new Date().toLocaleString('de-DE')}**\n\n`;
        content += `> [!IMPORTANT]\n`;
        content += `> Diese Berechtigungen können direkt über das **Dashboard (Tab: Security)** gesteuert werden.\n\n---\n\n`;

        content += `## 🛡️ Sicherheits-Zonen\n\n`;
        content += `| Zone | Status | Beschreibung | Warnhinweis |\n`;
        content += `| :--- | :--- | :--- | :--- |\n`;

        for (const zone of Object.values(this.config.zones)) {
            const statusIcon = zone.level === 'locked' ? '🔴 LOCKED' : zone.level === 'manual' ? '🟡 MANUAL' : '🟢 AUTO';
            content += `| **${zone.name}** | ${statusIcon} | ${zone.description} | ${zone.warning} |\n`;
        }

        content += `\n### 📂 Pfad-Zuordnung\n\n`;
        for (const zone of Object.values(this.config.zones)) {
            content += `#### ${zone.name}\n`;
            zone.paths.forEach(p => content += `- \`${p}\`\n`);
            content += `\n`;
        }

        content += `---\n\n## 🛠️ Tool-Berechtigungen\n\n`;
        content += `| Tool | Level | Status |\n`;
        content += `| :--- | :--- | :--- |\n`;
        for (const [tool, level] of Object.entries(this.config.tools)) {
            const icon = level === 'locked' ? '🚫' : level === 'manual' ? '✋' : '⚡';
            content += `| \`${tool}\` | ${level.toUpperCase()} | ${icon} |\n`;
        }

        content += `\n\n--- \n*Generated automatically by Sentinel Permission Bridge v7.1.*`;

        try {
            if (!fs.existsSync(path.dirname(handbookPath))) fs.mkdirSync(path.dirname(handbookPath), { recursive: true });
            fs.writeFileSync(handbookPath, content);
        } catch (e) {
            console.error("❌ [PERMISSION] Failed to sync handbook:", e);
        }
    }
}
