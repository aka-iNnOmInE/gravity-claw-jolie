/**
 * build_entity_wiki.ts v4.0
 * Echte DB-Spalten: user_name, user_id, timestamp, chat_title
 * Primärschlüssel: user_id (INTEGER) — mit Fallback auf user_name wenn NULL
 * Aufruf: npx tsx scripts/build_entity_wiki.ts
 */

import * as fs from "fs";
import * as path from "path";
import { execSync } from "child_process";
import Database from "better-sqlite3";

const WIKI = path.join(process.cwd(), "save", "wiki");
const ENC: BufferEncoding = "utf8";
const NOW = new Date().toISOString().slice(0, 10);
const MIN_MSGS = 2; // Mindest-Nachrichten ODER mind. 1 Memory-Eintrag

// Bekannte Bot user_ids die keine Profile bekommen
const BOT_IDS = new Set([136817688, 777000, 5336338691]);

// Verifizierte Fakten (Projektleiter), keyed by user_name (Fallback)
const VERIFIED: Record<string, string> = {
  "Heinz": `- Wohnort: Wien-Umgebung, Oesterreich\n- Rolle: Gruender/Betreiber Gravity Claw\n- Aktuelles Rad: Extreme Bull Rocket (von Gabriel gekauft)\n- Frueheres Rad: Houning Fastcharger (von Daniel gekauft)\n- Farbpraeferenz: Dunkel, schwarz mit weissen Akzenten`,
  "Gabriel": `- Rolle: Gebrauchtmarkt-Hub, testet und verkauft viele Raeder\n- Verkaufte Extreme Bull Rocket an Heinz\n- Hatte XWay, lieh ihn bei Rennen in Tschechien`,
  "Daniel": `- Wohnort: Haus im Ennstal (Steiermark)\n- Verkaufte Houning Fastcharger an Heinz\n- Expertise: Pads, Offroad | Ride: 67km, 80% Offroad, 1750Hm, 30.5kW`,
  "Alexander Mayer": `- Wohnort: Wien | Rad: Veteran Sherman L\n- ⚠️ NICHT verwechseln mit Alex (Spanien, user_id: 8769886256)`,
};
const VERIFIED_BY_ID: Record<number, string> = {
  6313804379: VERIFIED["Heinz"],
  8769886256: "- Wohnort: Spanien | Sprache: Spanisch\n- Enge Freundin von Heinz (privat, keine EUC-Fakten)\n- ⚠️ NICHT verwechseln mit Alexander Mayer (Wien)",
};

function rd(file: string): string {
  try { return fs.readFileSync(path.join(WIKI, file), { encoding: ENC }); } catch { return ""; }
}
function wr(file: string, content: string) {
  fs.writeFileSync(path.join(WIKI, file), content, { encoding: ENC });
}
function safeFn(s: string, id: string | number): string {
  return s.replace(/[^a-zA-Z0-9äöüÄÖÜß\-]/g, "_").replace(/_+/g, "_").slice(0, 60)
    + "_" + String(id).replace(/[^a-zA-Z0-9]/g, "") + "_entity.md";
}

// ── STEP 1+2: Grosse Wiki-Aggregate ─────────────────────────────────────────
console.log("\n[1+2] Lese Wiki-Aggregate...");
const BIG = ["EUC.md","Wheel.md","Pads.md","S22.md","Sherman_L.md","Lynx.md","P6.md","Orte_und_POIs.md"];
const bigLines: string[] = [];
for (const f of BIG) {
  const c = rd(f);
  if (c) { bigLines.push(...c.split("\n")); console.log("  OK: " + f + " (" + Math.round(c.length/1024) + "KB)"); }
  else console.log("  SKIP: " + f);
}

function wikiRefs(firstName: string): string[] {
  const re = new RegExp("\\b" + firstName + "\\b", "i");
  return [...new Set(bigLines.filter(l => re.test(l) && l.trim().length > 10))].slice(0, 15);
}

// ── STEP 3a: group_logs.sqlite ───────────────────────────────────────────────
console.log("\n[3a] Abfrage group_logs.sqlite...");

interface LogRow { user_name: string; user_id: number | null; text: string; timestamp: string; chat_id: string; chat_title: string; }

// Primärschlüssel: user_id wenn vorhanden, sonst synthetisch "name_<user_name>"
interface PersonLog {
  key: string;           // "id_12345" oder "name_Gabriel"
  user_id: number | null;
  names: string[];       // alle bekannten Display-Namen
  displayName: string;   // neuester Name
  byChannel: Map<string, { title: string; msgs: LogRow[] }>;
  totalMsgs: number;
}

const byKey = new Map<string, PersonLog>();

try {
  const gl = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });

  // Kanaele direkt aus chat_title
  const chats = gl.prepare(
    "SELECT DISTINCT chat_id, chat_title FROM group_logs WHERE chat_id IS NOT NULL"
  ).all() as { chat_id: string; chat_title: string | null }[];
  console.log("  Kanaele: " + chats.map(c => (c.chat_title || c.chat_id) + " (" + c.chat_id + ")").join(", "));

  // Alle user_id + user_name Kombinationen mit letztem Timestamp
  // COALESCE: wenn user_id NULL → verwende 'name_<user_name>' als Key
  const allSenders = gl.prepare(`
    SELECT
      user_id,
      user_name,
      MAX(timestamp) as last_seen,
      CASE WHEN user_id IS NOT NULL THEN 'id_' || user_id ELSE 'name_' || user_name END as ukey
    FROM group_logs
    WHERE user_name IS NOT NULL AND user_name != ''
    GROUP BY ukey, user_name
    ORDER BY ukey, last_seen ASC
  `).all() as { user_id: number | null; user_name: string; last_seen: string; ukey: string }[];

  console.log("  Sender-Eintraege (inkl. Namensaenderungen): " + allSenders.length);

  for (const row of allSenders) {
    if (row.user_id && BOT_IDS.has(row.user_id)) continue;
    const key = row.ukey;
    if (!byKey.has(key)) {
      byKey.set(key, { key, user_id: row.user_id, names: [], displayName: row.user_name, byChannel: new Map(), totalMsgs: 0 });
    }
    const p = byKey.get(key)!;
    if (!p.names.includes(row.user_name)) p.names.push(row.user_name);
    p.displayName = row.user_name; // letzter Name = aktuell
  }

  console.log("  Einzigartige Personen: " + byKey.size);

  // Nachrichten pro Person PRO Kanal
  for (const [key, person] of byKey) {
    for (const chat of chats) {
      let msgs: LogRow[];
      if (person.user_id !== null) {
        msgs = gl.prepare(`
          SELECT user_name, user_id, text, timestamp, chat_id, chat_title
          FROM group_logs
          WHERE chat_id = ? AND user_id = ?
            AND text IS NOT NULL AND text != '' AND text != '[Media/Other]'
          ORDER BY timestamp DESC LIMIT 20
        `).all(chat.chat_id, person.user_id) as LogRow[];
      } else {
        // Fallback: suche per user_name (für historische Einträge ohne user_id)
        msgs = gl.prepare(`
          SELECT user_name, user_id, text, timestamp, chat_id, chat_title
          FROM group_logs
          WHERE chat_id = ? AND user_name = ? AND user_id IS NULL
            AND text IS NOT NULL AND text != '' AND text != '[Media/Other]'
          ORDER BY timestamp DESC LIMIT 20
        `).all(chat.chat_id, person.displayName) as LogRow[];
      }
      if (msgs.length > 0) {
        person.byChannel.set(chat.chat_id, { title: chat.chat_title || chat.chat_id, msgs });
        person.totalMsgs += msgs.length;
      }
    }
  }

  gl.close();
  const active = [...byKey.values()].filter(p => p.totalMsgs > 0).length;
  console.log("  Personen mit Nachrichten: " + active);
} catch (e: any) {
  console.error("  FEHLER group_logs: " + e.message);
}

// ── STEP 3b: memory.sqlite ───────────────────────────────────────────────────
console.log("\n[3b] Abfrage memory.sqlite...");
interface MemRow { user_name: string; content: string; created_at: string; }
const memByName = new Map<string, MemRow[]>();

try {
  const mem = new Database(path.join(process.cwd(), "save", "memory.sqlite"), { readonly: true });

  // Schema erst prüfen
  const tables = mem.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
  console.log("  Tabellen: " + tables.map(t => t.name).join(", "));

  const rows = mem.prepare(`
    SELECT user_name, content, created_at FROM memories
    WHERE user_name IS NOT NULL AND content NOT LIKE '%[Media%' AND content != ''
    ORDER BY user_name, created_at DESC
  `).all() as MemRow[];
  mem.close();

  for (const r of rows) {
    if (!memByName.has(r.user_name)) memByName.set(r.user_name, []);
    memByName.get(r.user_name)!.push(r);
  }
  const total = [...memByName.values()].reduce((s,a) => s+a.length, 0);
  console.log("  " + total + " Fakten fuer " + memByName.size + " Personen: " + [...memByName.keys()].join(", "));
} catch (e: any) {
  console.warn("  WARN memory.sqlite: " + e.message);
}

function getMemFacts(person: PersonLog): MemRow[] {
  const results: MemRow[] = [];
  for (const [memName, rows] of memByName) {
    const hit = person.names.some(n =>
      n.split(/\s+/)[0].toLowerCase() === memName.split(/\s+/)[0].toLowerCase() ||
      n.toLowerCase() === memName.toLowerCase()
    );
    if (hit) results.push(...rows);
  }
  return results.slice(0, 25);
}

// Reine Memory-Personen (kein group_log Match)
const memOnlyNames = new Set<string>();
for (const memName of memByName.keys()) {
  const matched = [...byKey.values()].some(p =>
    p.names.some(n => n.split(/\s+/)[0].toLowerCase() === memName.split(/\s+/)[0].toLowerCase())
  );
  if (!matched) memOnlyNames.add(memName);
}
if (memOnlyNames.size > 0)
  console.log("  Nur-Memory (kein Log-Match): " + [...memOnlyNames].join(", "));

// ── STEP 4: Entity-Profile ───────────────────────────────────────────────────
console.log("\n[4] Erstelle Entity-Profile...");
let created = 0, updated = 0, skipped = 0;

function buildProfile(person: PersonLog) {
  const facts = getMemFacts(person);
  if (person.totalMsgs < MIN_MSGS && facts.length === 0) { skipped++; return; }

  const verByNumId = person.user_id ? VERIFIED_BY_ID[person.user_id] : null;
  const verByName = person.names.map(n => VERIFIED[n]).find(Boolean) || "";
  const verified = verByNumId || verByName;

  let stars = "⭐";
  if (verified) stars = "⭐⭐⭐";
  else if (facts.length >= 5 || person.totalMsgs >= 20) stars = "⭐⭐";
  else if (facts.length >= 1 || person.totalMsgs >= MIN_MSGS) stars = "⭐⭐";

  const channelSections = [...person.byChannel.entries()].map(([chatId, { title, msgs }]) =>
    `\n### ${title} (${chatId})\n` +
    msgs.slice(0, 5).map(m => `- **${(m.timestamp||"").slice(0,10)}**: ${m.text.slice(0,180)}`).join("\n")
  ).join("\n");

  const firstName = person.displayName.split(/\s+/)[0];
  const refs = wikiRefs(firstName);

  const personWikiFiles = fs.readdirSync(WIKI).filter(f =>
    f.endsWith(".md") && !f.includes("_entity") && !f.startsWith("COMMUNITY") &&
    !f.startsWith("INDEX") && !f.startsWith("TOC") &&
    f.replace(".md","").split("_")[0].toLowerCase() === firstName.toLowerCase()
  );
  const wikiContent = personWikiFiles.map(f => `#### ${f}\n` + rd(f)).join("\n");

  const idDisplay = person.user_id ? String(person.user_id) : "NULL (historisch/kein ID)";
  const keyType = person.user_id ? "user_id" : "user_name (Fallback)";

  const content = [
    `# Entitaet: ${person.displayName}`,
    `**Typ:** Person | **Erstellt:** ${NOW} | **Vertrauensstufe:** ${stars}`,
    ``,
    `## Identifikation`,
    `- **Telegram user_id:** ${idDisplay}`,
    `- **Schluessel-Typ:** ${keyType}`,
    `- **Aktueller Name:** ${person.displayName}`,
    `- **Alle bekannten Namen:** ${person.names.join(", ")}`,
    `- **Aktive Kanaele:** ${[...person.byChannel.values()].map(c => c.title).join(", ") || "keine"}`,
    `- **Nachrichten (Stichprobe):** ${person.totalMsgs}`,
    `- **Memory-Fakten:** ${facts.length}`,
    verified ? `\n## Verifizierte Fakten ⭐⭐⭐\n${verified}` : "",
    `\n## Nachrichten-Stichprobe (nach Kanal)`,
    channelSections || "*(keine)*",
    `\n## Gespeicherte Fakten (memory.sqlite)`,
    facts.length ? facts.map(r => `- **${r.created_at.slice(0,10)}** [${r.user_name}]: ${r.content.slice(0,200)}`).join("\n") : "*(keine)*",
    `\n## Personen-spezifische Wiki-Dateien`,
    wikiContent || "*(keine)*",
    `\n## Erwaehnt in Aggregat-Artikeln`,
    refs.length ? refs.map(l => "- " + l.trim()).join("\n") : "*(keine)*",
    `\n## Quellen`,
    person.totalMsgs > 0 ? `- group_logs.sqlite (user_id: ${idDisplay})` : "",
    facts.length ? `- memory.sqlite (${facts.length} Eintraege)` : "",
    ...personWikiFiles.map(f => `- ${f}`),
  ].filter(l => l !== "").join("\n");

  const filename = safeFn(person.displayName, person.user_id ?? "name_" + person.displayName);
  const existing = rd(filename);
  wr(filename, content);
  if (existing.length < 10) created++; else updated++;
}

for (const person of byKey.values()) buildProfile(person);

// Reine Memory-Personen
for (const memName of memOnlyNames) {
  const rows = (memByName.get(memName) || []).slice(0, 25);
  if (!rows.length) continue;
  const verified = VERIFIED[memName] || "";
  const stars = verified ? "⭐⭐⭐" : (rows.length >= 5 ? "⭐⭐" : "⭐");
  const refs = wikiRefs(memName.split(/\s+/)[0]);
  const content = [
    `# Entitaet: ${memName}`,
    `**Typ:** Person | **Erstellt:** ${NOW} | **Vertrauensstufe:** ${stars}`,
    `> Quelle: nur memory.sqlite (kein Telegram-Log-Eintrag gefunden)`,
    ``,
    `## Identifikation`,
    `- **Name:** ${memName}`,
    `- **Telegram user_id:** unbekannt`,
    `- **Memory-Fakten:** ${rows.length}`,
    verified ? `\n## Verifizierte Fakten ⭐⭐⭐\n${verified}` : "",
    `\n## Gespeicherte Fakten (memory.sqlite)`,
    rows.map(r => `- **${r.created_at.slice(0,10)}**: ${r.content.slice(0,200)}`).join("\n"),
    `\n## Erwaehnt in Aggregat-Artikeln`,
    refs.length ? refs.map(l => "- " + l.trim()).join("\n") : "*(keine)*",
  ].filter(l => l !== "").join("\n");
  wr(safeFn(memName, "mem"), content);
  created++;
}

console.log(`  Erstellt: ${created} | Aktualisiert: ${updated} | Uebersprungen: ${skipped}`);

// ── STEP 5: Relationship Graph ────────────────────────────────────────────────
console.log("\n[5] Beziehungs-Graph...");
const active = [...byKey.values()].filter(p => p.totalMsgs >= MIN_MSGS).sort((a,b) => b.totalMsgs - a.totalMsgs);

wr("COMMUNITY_relationship_graph.md", [
  `# EUC AT Community — Beziehungs-Graph`,
  `**Erstellt:** ${NOW} | Schluessel: user_id`,
  ``,
  `## Verifizierte Transaktionen`,
  "```",
  "Gabriel ──[Extreme Bull Rocket]──→ Heinz",
  "Daniel  ──[Houning Fastcharger]──→ Heinz",
  "Gabriel ──[XWay]──────────────→ Unbekannt",
  "Daniel  ──[Pads]──────────────→ Gabriel",
  "Mario   ──[Leihrad]───────────→ Nicole",
  "```",
  ``,
  `## Aktivste Mitglieder (Top 30)`,
  `| user_id | Name | Alle Namen | Kanaele | Msgs |`,
  `|---------|------|------------|---------|------|`,
  ...active.slice(0,30).map(p =>
    `| ${p.user_id ?? "NULL"} | ${p.displayName} | ${p.names.join(" / ")} | ${[...p.byChannel.values()].map(c=>c.title).join(", ")} | ${p.totalMsgs} |`
  ),
  ``,
  `## Alle Personen (${byKey.size} gesamt, ${skipped} unter Schwellwert)`,
  ...[...byKey.values()].sort((a,b) => a.displayName.localeCompare(b.displayName)).map(p =>
    `- **${p.displayName}** | ID: ${p.user_id ?? "NULL"} | Namen: ${p.names.join(", ")} | Msgs: ${p.totalMsgs}`
  ),
].join("\n"));
console.log("  OK: COMMUNITY_relationship_graph.md");

// ── STEP 6: Transaktions-Log ──────────────────────────────────────────────────
console.log("\n[6] Transaktions-Log...");
wr("COMMUNITY_transaction_log.md", `# EUC AT Community — Transaktions-Log
**Erstellt:** ${NOW}

## Verifiziert ⭐⭐⭐
| Datum | Von | An | Gegenstand | Typ |
|-------|-----|-----|-----------|-----|
| 2024-xx | Daniel | Heinz (user_id: 6313804379) | Houning Fastcharger | Verkauf |
| 2025-xx | Gabriel | Heinz (user_id: 6313804379) | Extreme Bull Rocket | Verkauf |

## Plausibel ⭐⭐
| Datum | Von | An | Gegenstand | Typ |
|-------|-----|-----|-----------|-----|
| 2025-xx | Gabriel | Unbekannt | XWay | Verkauf |
| 2026-04-15 | Daniel | Gabriel | Pads | Herstellung |
| 2026-xx | Mario | Nicole | EUC | Leihe (aktiv) |
`);
console.log("  OK: COMMUNITY_transaction_log.md");

// ── STEP 7: Index ─────────────────────────────────────────────────────────────
console.log("\n[7] Index aktualisieren...");
try {
  execSync("npx tsx scripts/generate_wiki_index.ts", { cwd: process.cwd(), stdio: "inherit" });
} catch (e: any) {
  console.warn("  Index-Fehler: " + e.message);
}

console.log(`
╔══════════════════════════════════════════════════════╗
║  Entity-Wiki v4.0 ABGESCHLOSSEN                      ║
║  Personen (group_logs):  ${String(byKey.size).padEnd(28)} ║
║  Profile erstellt:       ${String(created).padEnd(28)} ║
║  Profile aktualisiert:   ${String(updated).padEnd(28)} ║
║  Unter Schwellwert:      ${String(skipped).padEnd(28)} ║
╚══════════════════════════════════════════════════════╝
`);
