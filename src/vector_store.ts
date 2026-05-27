// ─── Vector Memory Store ─────────────────────────────────────────────────────
// SQLite + vector embeddings for semantic memory search.
// Embedding models use the same fallback pattern as chat models.

import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";
import { config } from "./config.js";

// ─── Paths ───────────────────────────────────────────────────────────────────

const SAVE_DIR = path.join(process.cwd(), "save");
const DB_PATH = path.join(SAVE_DIR, "memory.sqlite");
const EMBEDDING_MODELS_FILE = path.join(SAVE_DIR, "embedding_models.json");

// ─── Types ───────────────────────────────────────────────────────────────────

interface EmbeddingModel {
    id: string;
    priority: number;
    failedUntil?: number;  // Timestamp: skip until this time (cool-off)
}

interface MemoryRow {
    id: number;
    text: string;
    section: string;
    embedding: Buffer;
    created_at: string;
    source: string;
}

// ─── Database Initialization ─────────────────────────────────────────────────

let db: Database.Database;

function getDB(): Database.Database {
    if (!db) {
        if (!fs.existsSync(SAVE_DIR)) {
            fs.mkdirSync(SAVE_DIR, { recursive: true });
        }

        db = new Database(DB_PATH, { timeout: 5000 });
        db.pragma("journal_mode = WAL");  // Better performance

        db.exec(`
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                section TEXT NOT NULL,
                embedding BLOB NOT NULL,
                created_at TEXT DEFAULT (datetime('now')),
                source TEXT DEFAULT 'chat'
            );
        `);

        console.log("  🗄️ Vector store initialized:", DB_PATH);
    }
    return db;
}

// ─── Embedding Model Fallback ────────────────────────────────────────────────

const COOL_OFF_MS = 10 * 60 * 1000;  // 10 minutes

function loadEmbeddingModels(): EmbeddingModel[] {
    try {
        if (fs.existsSync(EMBEDDING_MODELS_FILE)) {
            const data = JSON.parse(fs.readFileSync(EMBEDDING_MODELS_FILE, "utf-8"));
            return data.sort((a: EmbeddingModel, b: EmbeddingModel) => b.priority - a.priority);
        }
    } catch (e) {
        console.error("❌ Failed to load embedding models:", e);
    }
    // Fallback defaults
    return [
        { id: "nvidia/llama-nemotron-embed-vl-1b-v2:free", priority: 10 },
        { id: "openai/text-embedding-3-small", priority: 5 },
    ];
}

const embeddingModels = loadEmbeddingModels();
const failedModels = new Map<string, number>(); // model -> failedUntil timestamp

/**
 * Generate an embedding vector for the given text.
 * Tries models in priority order, with cool-off on failure.
 */
async function getEmbedding(text: string): Promise<number[]> {
    const now = Date.now();

    for (const model of embeddingModels) {
        // Skip models in cool-off
        const failedUntil = failedModels.get(model.id) || 0;
        if (failedUntil > now) {
            continue;
        }

        try {
            console.log(`  🔢 Generating embedding with: ${model.id}`);

            const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${config.openRouterApiKey}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    model: model.id,
                    input: text,
                }),
            });

            if (!res.ok) {
                const errorText = await res.text();
                console.warn(`  ⚠️ Embedding failed with ${model.id} (${res.status}): ${errorText}`);
                failedModels.set(model.id, now + COOL_OFF_MS);
                continue;
            }

            const data: any = await res.json();
            const embedding = data.data?.[0]?.embedding;

            if (!embedding || !Array.isArray(embedding)) {
                console.warn(`  ⚠️ ${model.id} returned invalid embedding format.`);
                failedModels.set(model.id, now + COOL_OFF_MS);
                continue;
            }

            console.log(`  ✅ Embedding success (${model.id}): ${embedding.length} dimensions`);
            return embedding;

        } catch (err: any) {
            console.warn(`  ⚠️ ${model.id} threw error: ${err.message}`);
            failedModels.set(model.id, now + COOL_OFF_MS);
        }
    }

    throw new Error("All embedding models failed.");
}

// ─── Vector Math ─────────────────────────────────────────────────────────────

function cosineSimilarity(a: number[], b: number[]): number {
    // Handle vectors of different dimensions (different models)
    const len = Math.min(a.length, b.length);
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < len; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    return denominator === 0 ? 0 : dotProduct / denominator;
}

function embeddingToBuffer(embedding: number[]): Buffer {
    const float32 = new Float32Array(embedding);
    return Buffer.from(float32.buffer);
}

function bufferToEmbedding(buffer: Buffer): number[] {
    const float32 = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4);
    return Array.from(float32);
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Add a memory entry with its embedding to the database.
 */
export async function addMemory(text: string, section: string, source: string = "chat"): Promise<void> {
    const database = getDB();
    const embedding = await getEmbedding(text);
    const embeddingBuf = embeddingToBuffer(embedding);

    database.prepare(`
        INSERT INTO memories (text, section, embedding, source)
        VALUES (?, ?, ?, ?)
    `).run(text, section, embeddingBuf, source);

    console.log(`  🧠 Stored in vector DB: [${section}] "${text}"`);
}

/**
 * Search for the most relevant memories given a query.
 * Returns top K results sorted by cosine similarity.
 */
export async function searchMemories(query: string, topK: number = 10): Promise<{ id: number; text: string; section: string; score: number }[]> {
    const database = getDB();

    const rows = database.prepare("SELECT id, text, section, embedding FROM memories").all() as MemoryRow[];

    if (rows.length === 0) {
        return [];
    }

    let queryEmbedding: number[];
    try {
        queryEmbedding = await getEmbedding(query);
    } catch (err) {
        console.warn("  ⚠️ Could not generate query embedding, returning empty results.");
        return [];
    }

    // Score all memories
    const scored = rows.map(row => ({
        id: row.id,
        text: row.text,
        section: row.section,
        score: cosineSimilarity(queryEmbedding, bufferToEmbedding(row.embedding)),
    }));

    // Sort by score descending, take top K
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).filter(r => r.score > 0.3); // Only return if somewhat relevant
}

/**
 * Get stats about the memory database.
 */
export function getMemoryStats(): { count: number; dbSize: string } {
    const database = getDB();
    const row = database.prepare("SELECT COUNT(*) as cnt FROM memories").get() as { cnt: number };

    let dbSize = "0 B";
    try {
        if (fs.existsSync(DB_PATH)) {
            const bytes = fs.statSync(DB_PATH).size;
            if (bytes < 1024) dbSize = `${bytes} B`;
            else if (bytes < 1024 * 1024) dbSize = `${(bytes / 1024).toFixed(1)} KB`;
            else dbSize = `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        }
    } catch { /* ignore */ }

    return { count: row.cnt, dbSize };
}

/**
 * Delete a memory entry by ID.
 * Returns true if deleted, false if not found.
 */
export async function deleteMemory(id: number): Promise<boolean> {
    const database = getDB();
    const result = database.prepare("DELETE FROM memories WHERE id = ?").run(id);
    if (result.changes > 0) {
        console.log(`  🗑️ Deleted memory ID: ${id}`);
        return true;
    }
    return false;
}

/**
 * Update the text of a memory entry and regenerate its embedding.
 * Throws an error if the embedding generation fails.
 * Returns true if updated, false if not found.
 */
export async function updateMemory(id: number, newText: string): Promise<boolean> {
    const database = getDB();
    
    // First, verify the memory exists before generating a costly embedding
    const existing = database.prepare("SELECT id FROM memories WHERE id = ?").get(id);
    if (!existing) {
        return false;
    }

    // Generate new embedding (will throw if it fails, which is exactly what we want for safety)
    const embedding = await getEmbedding(newText);
    const embeddingBuf = embeddingToBuffer(embedding);

    database.prepare(`
        UPDATE memories 
        SET text = ?, embedding = ?
        WHERE id = ?
    `).run(newText, embeddingBuf, id);

    console.log(`  🔄 Updated memory ID: ${id} with new text and embedding.`);
    return true;
}
