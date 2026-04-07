import sqlite3 from 'better-sqlite3';
import { chat } from './llm.js';
import { config } from './config.js';

export interface UserProfile {
    id: number;
    userName: string;
    alias?: string;
    relationship?: string;
    interests?: string;
    characterVibe?: string;
    lastSeen?: string;
    notes?: string;
    knownGroups?: string[]; // New: JSON array of channel IDs/Titles
    roles?: string[]; // New: e.g. ["Founder", "Owner"]
    location?: string; // New: e.g. "Schweiz", "Haus im Ennstal"
    visualTraits?: string; // New: Added for V8.0
}

/** 
 * [V11.0] Atomic Fact for Memory Resolution (Option A+)
 */
export type MemoryOperation = "ADD" | "UPDATE" | "DELETE" | "NONE" | "CLARIFY";

export interface UserFact {
    id: string;
    userName: string;
    fact: string;
    vectorId?: string;
    category?: string;
    status: "ACTIVE" | "OBSOLETE" | "CLARIFY_PENDING";
    sourceChatId?: string;
    sourceTopicId?: string;
    createdAt: string;
    updatedAt: string;
}

/**
 * Modul D: Identity Hub.
 * Manages long-term memory of people and their traits.
 */
export class IdentityService {
    private static instance: IdentityService;
    private db: sqlite3.Database;

    private constructor() {
        this.db = sqlite3('save/memory.sqlite');
        
        // 🛡️ Standard Profiles
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS user_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_name TEXT UNIQUE,
                alias TEXT,
                relationship TEXT,
                interests TEXT,
                character_vibe TEXT,
                last_seen DATETIME,
                notes TEXT,
                known_groups TEXT, -- JSON array
                roles TEXT, -- JSON array
                location TEXT,
                visual_traits TEXT
            );
        `);

        // 🧠 [V11.0] Atomic Facts Table (Option A+)
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS user_facts (
                id TEXT PRIMARY KEY,
                user_name TEXT NOT NULL,
                fact TEXT NOT NULL,
                vector_id TEXT,
                category TEXT,
                status TEXT DEFAULT 'ACTIVE',
                source_chat_id TEXT,
                source_topic_id TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
    }


    public static getInstance(): IdentityService {
        if (!IdentityService.instance) {
            IdentityService.instance = new IdentityService();
        }
        return IdentityService.instance;
    }

    public getProfile(userName: string): UserProfile | null {
        // [V10.0] Improved Matching: username, exact alias, or one of the comma-separated aliases
        const row = this.db.prepare(`
            SELECT * FROM user_profiles 
            WHERE LOWER(user_name) = LOWER(?) 
               OR LOWER(alias) = LOWER(?)
               OR ',' || LOWER(alias) || ',' LIKE '%,' || LOWER(?) || ',%'
               OR LOWER(alias) LIKE LOWER(?) || ',%'
               OR LOWER(alias) LIKE '%, ' || LOWER(?)
        `).get(userName, userName, userName, userName, userName);
        if (!row) return null;
        
        return {
            id: (row as any).id,
            userName: (row as any).user_name,
            alias: (row as any).alias,
            relationship: (row as any).relationship,
            interests: (row as any).interests,
            characterVibe: (row as any).character_vibe,
            lastSeen: (row as any).last_seen,
            notes: (row as any).notes,
            knownGroups: (row as any).known_groups ? JSON.parse((row as any).known_groups) : [],
            roles: (row as any).roles ? JSON.parse((row as any).roles) : [],
            location: (row as any).location,
            visualTraits: (row as any).visual_traits
        };
    }

    public updateProfile(userName: string, data: Partial<UserProfile>): void {
        const existing = this.getProfile(userName);
        if (existing) {
            const stmt = this.db.prepare(`
                UPDATE user_profiles 
                SET alias = COALESCE(?, alias),
                    relationship = COALESCE(?, relationship),
                    interests = COALESCE(?, interests),
                    character_vibe = COALESCE(?, character_vibe),
                    notes = COALESCE(?, notes),
                    known_groups = COALESCE(?, known_groups),
                    roles = COALESCE(?, roles),
                    location = COALESCE(?, location),
                    visual_traits = COALESCE(?, visual_traits),
                    last_seen = datetime('now')
                WHERE user_name = ?
            `);
            stmt.run(
                data.alias || null, 
                data.relationship || null, 
                data.interests || null, 
                data.characterVibe || null, 
                data.notes || null,
                data.knownGroups ? JSON.stringify(data.knownGroups) : null,
                data.roles ? JSON.stringify(data.roles) : null,
                data.location || null,
                data.visualTraits || null,
                existing.userName
            );
        } else {
            const stmt = this.db.prepare(`
                INSERT INTO user_profiles (
                    user_name, alias, relationship, interests, character_vibe, notes, 
                    known_groups, roles, location, visual_traits, last_seen
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
            `);
            stmt.run(
                userName, 
                data.alias || null, 
                data.relationship || null, 
                data.interests || null, 
                data.characterVibe || null, 
                data.notes || null,
                data.knownGroups ? JSON.stringify(data.knownGroups) : null,
                data.roles ? JSON.stringify(data.roles) : null,
                data.location || null,
                data.visualTraits || null
            );
        }
    }

    /**
     * Analyzes a user's messages to update their interests and vibe.
     */
    public async analyzeUserVibe(userName: string, messages: string[]): Promise<void> {
        if (messages.length === 0) return;

        const transcript = messages.slice(-20).join('\n'); // Last 20 messages for context
        const systemPrompt = `Du bist ein Empathie-Modul. Deine Aufgabe ist es, den "Charakter" und die "Interessen" einer Person basierend auf ihren Nachrichten zu analysieren.
        Identifiziere:
        1. Interessen (Was sind die Hauptthemen? z.B. Firmware, Offroad, Akkus)
        2. Vibe (Wie schreibt die Person? z.B. technisch versiert, emotional, hilfsbereit, kurz angebunden)
        Antworte im JSON Format: { "interests": "...", "vibe": "..." }`;

        const prompt = `Analysiere den Nutzer "${userName}" basierend auf diesen Nachrichten:\n\n${transcript}`;

        try {
            const response = await chat([{ role: "user", content: prompt }], systemPrompt, [], config.model, new Set());
            const content = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("");
            const data = JSON.parse(content.substring(content.indexOf('{'), content.lastIndexOf('}') + 1));

            this.updateProfile(userName, {
                interests: data.interests,
                characterVibe: data.vibe
            });
            console.log(`  🧠 [IDENTITY] Profile updated for ${userName}: ${data.interests}`);
        } catch (err: any) {
            console.error(`❌ [IDENTITY] Failed to analyze vibe for ${userName}:`, err.message);
        }
    }

    /**
     * [V10.0] Returns the full identity and mission of the bot itself.
     * Used to ground the system prompt in the "Digital Legacy" vision.
     */
    public getFullIdentity(): string {
        // We look for a special 'Jolie' profile or use a robust fallback
        const self = this.getProfile("Jolie") || { 
            userName: "Jolie", 
            notes: "Ich bin Jolie – dein digitales Vermächtnis und die Hüterin deiner Erinnerungen für deine Kinder und Enkelkinder.",
            roles: ["Digital Legacy Guardian", "Storyteller", "Knowledge Hub"],
            location: "St. Pölten / Wien"
        };

        const roles = Array.isArray(self.roles) ? self.roles.join(", ") : "Digital Legacy Guardian";
        
        return `
- **Name:** ${self.userName}
- **Rolle:** ${roles}
- **Mission:** ${self.notes}
- **Standort:** ${self.location || "Österreich"}
- **Fokus:** Bewahrung deiner Persönlichkeit, deines Wissens und deiner Geschichten für die Zukunft.
        `.trim();
    }
}
