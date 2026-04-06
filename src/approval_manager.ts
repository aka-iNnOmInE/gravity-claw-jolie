import * as fs from 'fs';
import * as path from 'path';
import { config } from './config.js';

export type ApprovalStatus = 'locked' | 'manual' | 'auto';

export interface SmartRule {
    tool: string;
    entityId: string;
    entityName?: string;
    count: number;
    threshold: number;
    status: ApprovalStatus;
    lastUpdated: string;
    notes?: string;
    allowedOps: {
        read: boolean;
        write: boolean;
        delete: boolean;
    };
    zoneName?: string; // v9.4 Real Zone Data
}

interface ApprovalStore {
    rules: Record<string, SmartRule>;
}

/**
 * 🔐 Sovereign Governance: Smart Entity-Based Approval Manager (v9.4)
 */
export class ApprovalManager {
    private static instance: ApprovalManager;
    private filePath = path.join(process.cwd(), 'save', 'tool_approvals.json');
    private store: ApprovalStore = { rules: {} };
    
    // 🛡️ Hard-coded Trusted Entities (Heinz & My.Private-Office)
    private trustedEntityIds: Set<number>;

    private constructor() {
        this.trustedEntityIds = new Set([
            ...Array.from(config.allowedUserIds),
            ...Array.from(config.allowedChatIds)
        ]);
        this.load();
    }

    public static getInstance(): ApprovalManager {
        if (!ApprovalManager.instance) {
            ApprovalManager.instance = new ApprovalManager();
        }
        return ApprovalManager.instance;
    }

    private load() {
        if (fs.existsSync(this.filePath)) {
            try {
                const data = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
                // Legacy support migration
                if (data.approvals && !data.rules) {
                    this.migrateLegacyData(data);
                } else {
                    this.store = data;
                    this.ensureAllowedOps(); // v9.2 Migration
                }
            } catch (e) {
                console.error("❌ [APPROVAL] Failed to load approvals:", e);
            }
        }
    }

    private migrateLegacyData(legacy: any) {
        console.log("🔄 [APPROVAL] Migrating legacy approval data...");
        this.store = { rules: {} };
    }

    private save() {
        try {
            if (!fs.existsSync(path.dirname(this.filePath))) fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
            fs.writeFileSync(this.filePath, JSON.stringify(this.store, null, 2));
            this.syncHandbook();
        } catch (e) {
            console.error("❌ [APPROVAL] Failed to save approvals:", e);
        }
    }

    /**
     * Kern-Prüflogik für Smart Approvals.
     * v8.1: Kein blinder Bypass mehr für Whitelist-IDs.
     */
    public getStatus(tool: string, entityId: string): { status: ApprovalStatus; count: number; threshold: number } {
        const key = `${tool}:${entityId}`;
        let rule = this.store.rules[key];

        // 1. Manifestierung von Initial-Vertrauen (Heinz / Office)
        if (!rule && this.isTrustedSync(entityId)) {
            console.log(`🛡️ [APPROVAL] Manifesting initial trust for ${entityId} on tool ${tool}`);
            const entityName = this.getTrustedName(entityId);
            const riskInfo = this.getRiskNote(tool);
            
            // v9.3: Strict restrictive mapping
            const isReadTool = tool.endsWith('_list') || tool.startsWith('read_') || tool.endsWith('_get');
            const isWriteTool = tool.endsWith('_add') || tool.startsWith('write_') || tool.startsWith('send_');
            const isDeleteTool = tool.includes('delete') || tool.includes('remove');

            rule = {
                tool,
                entityId,
                entityName,
                count: 3,
                threshold: 3,
                status: 'auto',
                lastUpdated: new Date().toISOString(),
                notes: riskInfo,
                allowedOps: { 
                    read: isReadTool || isWriteTool, // v9.4: W implies R
                    write: isWriteTool, 
                    delete: isDeleteTool 
                }
            };
            this.store.rules[key] = rule;
            this.save();
        }

        if (!rule) {
            return { status: 'manual', count: 0, threshold: 3 };
        }

        return { 
            status: rule.status, 
            count: rule.count, 
            threshold: rule.threshold 
        };
    }

    private getTrustedName(entityId: string): string {
        const num = Number(entityId);
        if (config.allowedUserIds.has(num)) return "Heinz (Personal)";
        if (config.allowedChatIds.has(num)) return "My-Private-Office";
        return `Besitzer (${entityId})`;
    }

    /**
     * Erhöht den Zähler für eine spezifische Regel.
     */
    public recordApproval(tool: string, entityId: string, entityName?: string) {
        if (this.isTrustedSync(entityId)) return;

        const key = `${tool}:${entityId}`;
        if (!this.store.rules[key]) {
            const riskInfo = this.getRiskNote(tool);
            const isReadTool = tool.endsWith('_list') || tool.startsWith('read_') || tool.endsWith('_get');
            const isWriteTool = tool.endsWith('_add') || tool.startsWith('write_') || tool.startsWith('send_');

            this.store.rules[key] = {
                tool,
                entityId,
                entityName,
                count: 0,
                threshold: 3,
                status: 'manual',
                lastUpdated: new Date().toISOString(),
                notes: riskInfo,
                allowedOps: { 
                    read: isReadTool || isWriteTool, // v9.4: W implies R
                    write: isWriteTool, 
                    delete: false 
                }
            };
        }

        const rule = this.store.rules[key];
        rule.count++;
        rule.lastUpdated = new Date().toISOString();
        if (entityName) rule.entityName = entityName;

        if (rule.count >= rule.threshold) {
             rule.status = 'auto';
             if (rule.allowedOps.write) rule.allowedOps.read = true; // v9.4 Coupling
             console.log(`✨ [APPROVAL] Smart-Rule activated: '${tool}' for '${entityName || entityId}' is now AUTO.`);
        }

        this.save();
    }

    /**
     * 🗣️ [V9.4] Verbal Authorization: Sets a rule to Full Trust (3/3 AUTO) immediately.
     */
    public setFullTrust(tool: string, entityId: string, entityName?: string) {
        const key = `${tool}:${entityId}`;
        const isReadTool = tool.endsWith('_list') || tool.startsWith('read_') || tool.endsWith('_get');
        const isWriteTool = tool.endsWith('_add') || tool.startsWith('write_') || tool.startsWith('send_');
        const isDeleteTool = tool.includes('delete') || tool.includes('remove');

        this.store.rules[key] = {
            tool,
            entityId,
            entityName: entityName || this.getTrustedName(entityId),
            count: 3,
            threshold: 3,
            status: 'auto',
            lastUpdated: new Date().toISOString(),
            notes: "Manuelle Voll-Autorisierung (v9.4)",
            allowedOps: { 
                read: isReadTool || isWriteTool, 
                write: isWriteTool, 
                delete: isDeleteTool 
            }
        };
        this.save();
    }

    public updateRule(tool: string, entityId: string, updates: Partial<SmartRule>) {
        const key = `${tool}:${entityId}`;
        if (this.store.rules[key]) {
            this.store.rules[key] = { ...this.store.rules[key], ...updates, lastUpdated: new Date().toISOString() };
            // v9.4: Re-enforce coupling on manual update
            if (this.store.rules[key].allowedOps.write) {
                this.store.rules[key].allowedOps.read = true;
            }
            this.save();
        }
    }

    public revokeRule(tool: string, entityId: string) {
        const key = `${tool}:${entityId}`;
        const existing = this.store.rules[key];
        
        if (existing) {
            existing.status = 'manual';
            existing.count = 0;
            existing.lastUpdated = new Date().toISOString();
            existing.allowedOps = { read: true, write: false, delete: false };
            console.log(`🛡️ [APPROVAL] Sovereign Revoke: '${tool}' for '${entityId}' reset to 0/3 MANUAL.`);
        } else {
            const riskInfo = this.getRiskNote(tool);
            this.store.rules[key] = {
                tool,
                entityId,
                entityName: this.getTrustedName(entityId),
                count: 0,
                threshold: 3,
                status: 'manual',
                lastUpdated: new Date().toISOString(),
                notes: riskInfo,
                allowedOps: { read: true, write: false, delete: false }
            };
        }
        this.save();
    }

    public getRules(): SmartRule[] {
        const rules = Object.values(this.store.rules);
        let configData: any;
        try {
            configData = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'save', 'permissions_config.json'), 'utf-8'));
        } catch (e) {
            return rules;
        }
        
        return rules.map(rule => {
            let zoneName = "Zone 3: Sandbox"; // Default
            for (const zKey in configData.zones) {
                const zone = configData.zones[zKey];
                if (zone.paths.some((p: string) => rule.tool.includes(p) || (rule.entityId && rule.entityId.includes(p)))) {
                    zoneName = zone.name;
                    break;
                }
            }
            if (rule.tool.includes('calendar')) zoneName = configData.zones.zone2.name;
            if (rule.tool.includes('repo')) zoneName = configData.zones.zone1.name;
            if (rule.tool.includes('telegram')) zoneName = configData.zones.zone1.name;

            return { ...rule, zoneName };
        });
    }

    private getRiskNote(tool: string): string {
        const risks: any = {
            'send_telegram_message': 'Datenweitergabe nach außen.',
            'write_repo_file': 'Programmcode-Manipulation.',
            'google_calendar_list': 'Privatsphäre-Verlust.',
            'google_calendar_add': 'Termin-Fälschung möglich.'
        };
        return risks[tool] || "Keine spezifischen Sicherheits-Warnungen.";
    }

    private isTrustedSync(entityId: string): boolean {
        const num = Number(entityId);
        if (entityId === 'Jolie' || entityId === 'Jolie-System') return true;
        if (isNaN(num)) return false;
        return this.trustedEntityIds.has(num);
    }

    private ensureAllowedOps() {
        let changed = false;
        for (const key in this.store.rules) {
            const rule = this.store.rules[key];
            const isReadTool = rule.tool.endsWith('_list') || rule.tool.startsWith('read_') || rule.tool.endsWith('_get');
            const isWriteTool = rule.tool.endsWith('_add') || rule.tool.startsWith('write_') || rule.tool.startsWith('send_');
            const isDeleteTool = rule.tool.includes('delete') || rule.tool.includes('remove');

            if (!rule.allowedOps || (isReadTool && !isWriteTool && rule.allowedOps.write)) {
                rule.allowedOps = {
                    read: isReadTool || (rule.status === 'auto' && isWriteTool),
                    write: isWriteTool && (rule.status === 'auto'),
                    delete: isDeleteTool && (rule.status === 'auto')
                };
                changed = true;
            }
            // v9.4 Auto-Coupling enforcement
            if (rule.allowedOps.write && !rule.allowedOps.read) {
                rule.allowedOps.read = true;
                changed = true;
            }
        }
        
        if (!this.store.rules['google_calendar_list:Jolie']) {
            this.store.rules['google_calendar_list:Jolie'] = {
                tool: 'google_calendar_list',
                entityId: 'Jolie',
                entityName: 'Jolie (Assistant Account)',
                count: 3,
                threshold: 3,
                status: 'auto',
                lastUpdated: new Date().toISOString(),
                notes: 'Selbst-Management Jolie Account.',
                allowedOps: { read: true, write: false, delete: false }
            };
            changed = true;
        }

        if (changed) this.save();
    }

    public async syncHandbook() {
        const handbookPath = path.join(process.cwd(), 'save', 'audit', 'PERMISSIONS_HANDBOOK.md');
        let content = `# 🔐 Jolie Smart-Permissions (Hintergrund-Regeln)\n\n`;
        content += `Diese Liste dokumentiert die von Jolie "gelernten" Verhaltensregeln. Letztes Update: **${new Date().toLocaleString('de-DE')}**\n\n`;
        
        content += `## 🧠 Aktive Smart-Rules (X/3)\n\n`;
        content += `| Tool | Ziel (Entity) | Status | Fortschritt | Zuletzt |\n`;
        content += `| :--- | :--- | :--- | :--- | :--- |\n`;

        const rules = this.getRules();
        if (rules.length === 0) {
            content += `| - | - | Keine Regeln gelernt | - | - |\n`;
        } else {
            rules.forEach(r => {
                const icon = r.status === 'auto' ? '🟢 AUTO' : '🟡 MANUAL';
                content += `| \`${r.tool}\` | **${r.entityName || r.entityId}** | ${icon} | ${r.count} / ${r.threshold} | ${new Date(r.lastUpdated).toLocaleDateString()} |\n`;
            });
        }

        content += `\n\n--- \n*Generated by Sentinel Smart-Governance v9.4 (Logical Truth).*`;
        try {
            fs.writeFileSync(handbookPath, content);
        } catch (e) {
            console.error("❌ Failed to sync handbook:", e);
        }
    }
}
