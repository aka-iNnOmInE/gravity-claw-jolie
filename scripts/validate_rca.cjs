const fs = require('fs');
const path = require('path');

const projectRoot = 'C:/Users/heinz/Desktop/Gravity Claw';
const journalPath = path.join(projectRoot, 'save/audit/communication_journal.md');
const rcaPath = path.join(projectRoot, 'save/audit/lessons_learned.md');

if (!fs.existsSync(journalPath) || !fs.existsSync(rcaPath)) {
    console.error("❌ ERROR: Journal oder RCA Datei fehlt.");
    process.exit(1);
}

const journalContent = fs.readFileSync(journalPath, 'utf8');
const rcaContent = fs.readFileSync(rcaPath, 'utf8');

// Finde die letzte Ref-Nummer im communication_journal.md
const journalMatches = [...journalContent.matchAll(/^### \[Ref: (#v[\d\.]+)\]/gm)];
if (journalMatches.length === 0) {
    console.error("⚠️ WARNING: Keine Referenz-Tags im Journal gefunden.");
    process.exit(0);
}

const lastJournalRef = journalMatches[journalMatches.length - 1][1];

// Finde diesen Tag in der RCA
const rcaSectionRegex = new RegExp(`(?:^|\\n)### \\\[Ref: ${lastJournalRef}\\\]([\\s\\S]*?)(?=(?:\\n### \\\[Ref: )|$)`);
const rcaMatch = rcaContent.match(rcaSectionRegex);



if (!rcaMatch) {
    console.error("\n=======================================================");
    console.error(`🛑 RCA VALIDATION FAILED (System Lock)`);
    console.error("=======================================================");
    console.error(`Der letzte Journal-Eintrag ist [${lastJournalRef}].`);
    console.error(`In 'save/audit/lessons_learned.md' existiert aber kein Eintrag mit dieser Referenz-Nummer.`);
    console.error(`👉 PFLICHT: Bevor dieser Task abgeschlossen werden kann, MUSS in 'lessons_learned.md' ein Abschnitt '### [Ref: ${lastJournalRef}]' hinzugefügt werden.`);
    console.error("=======================================================\n");
    process.exit(1);
}

const rcaSection = rcaMatch[1];
const hasFire = /- \*\*(?:Fire|Ursache)\*\*:?/i.test(rcaSection);
const hasBurn = /- \*\*(?:Burn|Auswirkung)\*\*:?/i.test(rcaSection);
const hasLearn = /- \*\*(?:Learn|Lektion)\*\*:?/i.test(rcaSection);

if (!(hasFire && hasBurn && hasLearn)) {
    console.error("\n=======================================================");
    console.error(`🛑 RCA VALIDATION FAILED (System Lock)`);
    console.error("=======================================================");
    console.error(`Der RCA-Eintrag [${lastJournalRef}] existiert, aber die Pflicht-Struktur fehlt.`);
    console.error(`Es MÜSSEN folgende Bullet-Points exakt (inkl. Bold-Markdown) vorhanden sein:`);
    console.error(`- **Fire**: [Text]`);
    console.error(`- **Burn**: [Text]`);
    console.error(`- **Learn**: [Text]`);
    console.error("=======================================================\n");
    process.exit(1);
}

console.log(`✅ RCA Validierung bestanden: Eintrag [${lastJournalRef}] ist im Master-Archiv gesichert.`);
process.exit(0);
