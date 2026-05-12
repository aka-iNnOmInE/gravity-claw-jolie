/**
 * check_db_schema.ts — DB-Schema Diagnose
 * Aufruf: npx tsx scripts/check_db_schema.ts
 */
import * as path from "path";
import Database from "better-sqlite3";

const glPath = path.join(process.cwd(), "save", "group_logs.sqlite");
const memPath = path.join(process.cwd(), "save", "memory.sqlite");

// ── group_logs.sqlite ────────────────────────────────────────────────────────
const gl = new Database(glPath, { readonly: true });

console.log("=== SCHEMA: group_logs ===");
const schema = gl.prepare("PRAGMA table_info(group_logs)").all() as any[];
schema.forEach(c => console.log(`  ${c.cid}: ${c.name} (${c.type})`));

const total = (gl.prepare("SELECT COUNT(*) as n FROM group_logs").get() as any).n;
console.log(`\n=== GESAMT: ${total} Zeilen ===`);

// sender_id Befuellung
for (const col of ["sender_id", "user_id", "from_id"]) {
  try {
    const w = (gl.prepare(`SELECT COUNT(*) as n FROM group_logs WHERE ${col} IS NOT NULL AND ${col} != ''`).get() as any).n;
    const wo = (gl.prepare(`SELECT COUNT(*) as n FROM group_logs WHERE ${col} IS NULL OR ${col} = ''`).get() as any).n;
    console.log(`${col}: ${w} gefuellt, ${wo} NULL/leer`);
  } catch { /* Spalte existiert nicht */ }
}

// sender_name Befuellung
try {
  const n = (gl.prepare("SELECT COUNT(*) as n FROM group_logs WHERE sender_name IS NOT NULL AND sender_name != ''").get() as any).n;
  console.log(`sender_name gefuellt: ${n}`);
} catch (e: any) { console.log("sender_name: " + e.message); }

// Kanaele
console.log("\n=== KANAELE ===");
try {
  const chats = gl.prepare("SELECT chat_id, COUNT(*) as n FROM group_logs GROUP BY chat_id ORDER BY n DESC").all() as any[];
  chats.forEach(c => console.log(`  ${c.chat_id}: ${c.n} Nachrichten`));
} catch (e: any) { console.log(e.message); }

// Stichprobe
console.log("\n=== STICHPROBE (2 Zeilen) ===");
const sample = gl.prepare("SELECT * FROM group_logs WHERE sender_name IS NOT NULL LIMIT 2").all() as any[];
sample.forEach((r, i) => console.log(`  [${i}] ` + JSON.stringify(r).slice(0, 300)));

// Top-Sender
console.log("\n=== TOP 10 SENDER (by name) ===");
try {
  const senders = gl.prepare(
    "SELECT sender_name, COUNT(*) as n FROM group_logs WHERE sender_name IS NOT NULL AND sender_name != '' GROUP BY sender_name ORDER BY n DESC LIMIT 10"
  ).all() as any[];
  senders.forEach(s => console.log(`  ${s.sender_name}: ${s.n} Nachrichten`));
} catch (e: any) { console.log(e.message); }

gl.close();

// ── memory.sqlite ────────────────────────────────────────────────────────────
console.log("\n=== memory.sqlite ===");
try {
  const mem = new Database(memPath, { readonly: true });
  const tables = mem.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[];
  console.log("Tabellen: " + tables.map((t: any) => t.name).join(", "));
  for (const t of tables) {
    const cols = mem.prepare(`PRAGMA table_info(${t.name})`).all() as any[];
    const cnt = (mem.prepare(`SELECT COUNT(*) as n FROM ${t.name}`).get() as any).n;
    console.log(`  ${t.name} (${cnt} Zeilen): ` + cols.map((c: any) => c.name).join(", "));
  }
  // Stichprobe memories
  try {
    const ms = mem.prepare("SELECT * FROM memories LIMIT 2").all() as any[];
    ms.forEach((r, i) => console.log(`  [mem${i}] ` + JSON.stringify(r).slice(0, 250)));
  } catch {}
  mem.close();
} catch (e: any) { console.log("memory.sqlite: " + e.message); }

console.log("\nDone.");
