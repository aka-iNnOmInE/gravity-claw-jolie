const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../save/audit/communication_journal.md');
let content = fs.readFileSync(file, 'utf8');

const replacements = [
    { from: '### [Ref: #v2.123] Migration Fix V17.2 & Projekt-Abschluss 2026-05-12', to: '### [Ref: #v2.0001] Migration Fix V17.2 & Projekt-Abschluss 2026-05-12' },
    { from: '### [Ref: #v17.3] Intelligence Dashboard & Newsletter Overhaul 2026-05-12', to: '### [Ref: #v2.0002] Intelligence Dashboard & Newsletter Overhaul 2026-05-12' },
    { from: '### [Ref: #v23.0] Totalausfall-Recovery & Failure-Mode Hardening 2026-05-23', to: '### [Ref: #v2.0003] Totalausfall-Recovery & Failure-Mode Hardening 2026-05-23' },
    { from: '### [Ref: #v24.0] Gedaechtnis-Korrektur-Feature & Pre-Existing Bug Fixes', to: '### [Ref: #v2.0004] Gedaechtnis-Korrektur-Feature & Pre-Existing Bug Fixes' },
    { from: '### [Ref: #v25.0] Supervision-Luecke: Wer ueberwacht den Watchdog?', to: '### [Ref: #v2.0005] Supervision-Luecke: Wer ueberwacht den Watchdog?' },
    { from: '### [Ref: #v26.0] RCA Validator Fix, Governance Update & Prompt Tune', to: '### [Ref: #v2.0006] RCA Validator Fix, Governance Update & Prompt Tune' },
    { from: '### [Ref: #v27.0] Event-Loop Starvation & Guardian Timing Fix', to: '### [Ref: #v2.0007] Event-Loop Starvation & Guardian Timing Fix' },
    { from: '### **[2026-06-09] Session Log #v28.0**', to: '### [Ref: #v2.0008] Session Log (Event-Loop Starvation)' },
    { from: '### [Ref: #v28.0] Daily Digest Architecture Rework & Newsletter Stability', to: '### [Ref: #v2.0009] Daily Digest Architecture Rework & Newsletter Stability' },
    { from: '### [Ref: #v2.0016] [System-Reparatur: Scheduler, Ghost-Jobs & Topic Fallback]', to: '### [Ref: #v2.0010] [System-Reparatur: Scheduler, Ghost-Jobs & Topic Fallback]' },
    { from: '### [Ref: #v2.0017] [Thread-Init & Audit Fixes]', to: '### [Ref: #v2.0011] [Thread-Init & Audit Fixes]' },
    { from: '### [Ref: #v2.0018] [Prompt Engineering & Determinism]', to: '### [Ref: #v2.0012] [Prompt Engineering & Determinism]' },
    { from: '### [Ref: #v2.0019] [System-Audit Cleanup & Prompt Evolution]', to: '### [Ref: #v2.0013] [System-Audit Cleanup & Prompt Evolution]' }
];

for (const r of replacements) {
    if (content.includes(r.from)) {
        content = content.replace(r.from, r.to);
        console.log(`Replaced ${r.from} -> ${r.to}`);
    } else {
        console.log(`NOT FOUND: ${r.from}`);
    }
}

fs.writeFileSync(file, content, 'utf8');
console.log('Journal renumbering complete.');
