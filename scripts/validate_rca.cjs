const fs = require('fs');
const path = require('path');

const projectRoot = 'C:/Users/heinz/Desktop/Gravity Claw';
const journalPath = path.join(projectRoot, 'save/audit/communication_journal.md');
const rcaPath = path.join(projectRoot, 'save/audit/lessons_learned.md');
const fixMode = process.argv.includes('--fix');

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

// --- Matching-Logik: Exakt ODER Suffix-Varianten ---

// 1. Exakter Match
const rcaExactRegex = new RegExp(`(?:^|\\n)### \\[Ref: ${lastJournalRef.replace(/\./g, '\\.')}\\]([\\s\\S]*?)(?=(?:\\n### \\[Ref: )|$)`);
const exactMatch = rcaContent.match(rcaExactRegex);

// 2. Suffix-Matches (z.B. #v24.0a, #v24.0b, ...)
const rcaSuffixRegex = new RegExp(`### \\[Ref: ${lastJournalRef.replace(/\./g, '\\.')}([a-z])\\]`, 'g');
const suffixMatches = [...rcaContent.matchAll(rcaSuffixRegex)];

if (exactMatch) {
    // Exakter Match gefunden → Fire/Burn/Learn validieren
    const rcaSection = exactMatch[1];
    validateFireBurnLearn(lastJournalRef, rcaSection);
    console.log(`✅ RCA Validierung bestanden: Eintrag [${lastJournalRef}] ist im Master-Archiv gesichert.`);
    process.exit(0);

} else if (suffixMatches.length > 0) {
    // Suffix-Matches gefunden → Jeden einzelnen validieren
    const suffixLabels = suffixMatches.map(m => `${lastJournalRef}${m[1]}`);
    console.log(`ℹ️  RCA für [${lastJournalRef}] durch ${suffixMatches.length} Suffix-Einträge abgedeckt: ${suffixLabels.join(', ')}`);

    let allValid = true;
    for (const suffix of suffixLabels) {
        const sectionRegex = new RegExp(`(?:^|\\n)### \\[Ref: ${suffix.replace(/\./g, '\\.')}\\]([\\s\\S]*?)(?=(?:\\n### \\[Ref: )|$)`);
        const sectionMatch = rcaContent.match(sectionRegex);
        if (sectionMatch) {
            try {
                validateFireBurnLearn(suffix, sectionMatch[1]);
            } catch (e) {
                allValid = false;
            }
        }
    }

    if (allValid) {
        console.log(`✅ RCA Validierung bestanden: [${lastJournalRef}] ist durch ${suffixMatches.length} Detail-Einträge vollständig abgedeckt.`);
        process.exit(0);
    } else {
        process.exit(1);
    }

} else {
    // Kein Match → Fehler
    console.error("\n=======================================================");
    console.error(`🛑 RCA VALIDATION FAILED (System Lock)`);
    console.error("=======================================================");
    console.error(`Der letzte Journal-Eintrag ist [${lastJournalRef}].`);
    console.error(`In 'save/audit/lessons_learned.md' existiert aber kein Eintrag mit dieser Referenz-Nummer.`);
    console.error(`👉 PFLICHT: Bevor dieser Task abgeschlossen werden kann, MUSS in 'lessons_learned.md' ein Abschnitt '### [Ref: ${lastJournalRef}]' hinzugefügt werden.`);
    console.error("=======================================================\n");

    if (fixMode) {
        autoRepair(lastJournalRef);
    }

    process.exit(1);
}

// --- Hilfsfunktionen ---

function validateFireBurnLearn(ref, sectionContent) {
    const hasFire = /- \*\*(?:Fire|Ursache)\*\*:?/i.test(sectionContent);
    const hasBurn = /- \*\*(?:Burn|Auswirkung)\*\*:?/i.test(sectionContent);
    const hasLearn = /- \*\*(?:Learn|Lektion)\*\*:?/i.test(sectionContent);

    if (!(hasFire && hasBurn && hasLearn)) {
        console.error("\n=======================================================");
        console.error(`🛑 RCA VALIDATION FAILED (System Lock)`);
        console.error("=======================================================");
        console.error(`Der RCA-Eintrag [${ref}] existiert, aber die Pflicht-Struktur fehlt.`);
        console.error(`Es MÜSSEN folgende Bullet-Points exakt (inkl. Bold-Markdown) vorhanden sein:`);
        if (!hasFire) console.error(`  ❌ - **Fire**: [Text]`);
        if (!hasBurn) console.error(`  ❌ - **Burn**: [Text]`);
        if (!hasLearn) console.error(`  ❌ - **Learn**: [Text]`);
        console.error("=======================================================\n");
        throw new Error(`Incomplete RCA for ${ref}`);
    }
}

function autoRepair(ref) {
    console.log(`\n🔧 AUTO-REPAIR (--fix): Füge Skelett-Eintrag für [${ref}] ein...`);

    const today = new Date().toISOString().split('T')[0].split('-').reverse().join('.');
    const skeleton = `\n### [Ref: ${ref}] TODO - Titel ergänzen\n- **Datum**: ${today}\n- **Fire**: TODO - Ursache beschreiben\n- **Burn**: TODO - Auswirkung beschreiben\n- **Learn**: TODO - Lektion beschreiben\n`;

    const currentContent = fs.readFileSync(rcaPath, 'utf8');
    fs.writeFileSync(rcaPath, currentContent.trimEnd() + '\n' + skeleton, 'utf8');

    console.log(`✅ Skelett eingefügt. Die TODO-Marker MÜSSEN noch vom Agent befüllt werden.`);
    console.log(`   Danach: node scripts/validate_rca.cjs (ohne --fix) zur Verifikation.\n`);
}
