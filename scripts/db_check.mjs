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

const sId = '-1001323459693';
lines.push(`\n=== CHECKPOINT STATUS (Chat ${sId}) ===`);
const states = logDb.prepare(`SELECT * FROM migration_state WHERE chat_id = ?`).all(sId);
for (const s of states) {
    const ts = s.last_processed_timestamp;
    let dateStr = 'NIE';
    if (ts) {
        if (typeof ts === 'number') {
            dateStr = new Date(ts * 1000).toISOString();
        } else if (typeof ts === 'string') {
            dateStr = ts.includes('T') ? ts : new Date(parseInt(ts) * 1000).toISOString();
        }
    }
    lines.push(`  Topic ${s.topic_id}: bis ${dateStr}`);
}


lines.push("\n=== AUDIT LOG ===");
const audits = logDb.prepare(`SELECT * FROM migration_audit WHERE chat_id = ? ORDER BY timestamp DESC`).all(sId);
for (const a of audits) {
    const startTs = a.batch_start;
    const endTs = a.batch_end;
    let startStr = 'k.A.';
    let endStr = 'k.A.';
    
    if (startTs) {
        if (typeof startTs === 'number') startStr = new Date(startTs * 1000).toISOString();
        else if (typeof startTs === 'string') startStr = startTs.includes('T') ? startTs : new Date(parseInt(startTs) * 1000).toISOString();
    }
    if (endTs) {
        if (typeof endTs === 'number') endStr = new Date(endTs * 1000).toISOString();
        else if (typeof endTs === 'string') endStr = endTs.includes('T') ? endTs : new Date(parseInt(endTs) * 1000).toISOString();
    }
    lines.push(`  Batch ${startStr} → ${endStr} | +${a.facts_added} | model=${a.model_id}`);
}




const report = lines.join("\n");
fs.writeFileSync(path.join(process.cwd(), "save", "migration_final_report.txt"), report);
console.log(report);

memDb.close();
logDb.close();
