import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const memDb = new Database(path.join(process.cwd(), "save", "memory.sqlite"), { readonly: true });
const logDb = new Database(path.join(process.cwd(), "save", "group_logs.sqlite"), { readonly: true });
const lines = [];

lines.push("=== MIGRATION REPORT V11.2 – LOCAL EUC GROUP RIDES ===");
lines.push(`Zeitpunkt: ${new Date().toISOString()}\n`);

const factCount = memDb.prepare(`SELECT COUNT(*) as c FROM user_facts WHERE status = 'ACTIVE'`).get();
lines.push(`📊 Aktive Fakten gesamt: ${factCount.c}`);

lines.push("\n=== FAKTEN PRO PERSON ===");
const byUser = memDb.prepare(`SELECT user_name, COUNT(*) as cnt FROM user_facts WHERE status = 'ACTIVE' GROUP BY user_name ORDER BY cnt DESC`).all();
for (const u of byUser) lines.push(`  ${u.user_name}: ${u.cnt}`);

lines.push("\n=== BEISPIEL-FAKTEN (je 3 pro Top-5 Person) ===");
const topUsers = byUser.slice(0, 5);
for (const u of topUsers) {
    lines.push(`\n  --- ${u.user_name} ---`);
    const facts = memDb.prepare(`SELECT fact, category FROM user_facts WHERE user_name = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 3`).all(u.user_name);
    for (const f of facts) lines.push(`    [${f.category}] ${f.fact}`);
}

lines.push("\n\n=== CHECKPOINT STATUS ===");
const states = logDb.prepare(`SELECT * FROM migration_state WHERE chat_id = '-1002420417981'`).all();
for (const s of states) lines.push(`  Topic ${s.topic_id}: bis ${s.last_processed_timestamp}`);

lines.push("\n=== AUDIT LOG ===");
const audits = logDb.prepare(`SELECT * FROM migration_audit WHERE chat_id = '-1002420417981' ORDER BY timestamp DESC`).all();
for (const a of audits) lines.push(`  Batch ${a.batch_start} → ${a.batch_end} | +${a.facts_added} | model=${a.model_id}`);

const report = lines.join("\n");
fs.writeFileSync(path.join(process.cwd(), "save", "migration_final_report.txt"), report);
console.log(report);

memDb.close();
logDb.close();
