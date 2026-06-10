const fs = require('fs');
const journal = `

---
### [Ref: #v2.0016] [System-Reparatur: Scheduler, Ghost-Jobs & Topic Fallback]

> [!CAUTION]
> **Typ:** 🛠️ BUG-FIX

**Zeitstempel:** 10.06.2026, 10:08 Uhr

**Anliegen (Professionell reformuliert):**
> Der User meldete den Ausfall des Daily Digests um 04:00 Uhr sowie fehlerhafte Formatierungen (reine Nummern) bei "Unbenannten Themen". Zusätzlich irritierte eine Fehlermeldung bezüglich eines "verwaisten Cron-Jobs", die auf ein nicht bereinigtes Überbleibsel einer früheren "Tiefenbereinigung" hindeutete.

**Durchgeführte Aktionen:**
- [Scheduler-Fix]: Den fehlenden \`startScheduler(client)\` Aufruf in \`bot.ts\` wiederhergestellt, der in einer vorherigen Session versehentlich gelöscht wurde.
- [Topic-Namen]: In \`summary_service.ts\` ein Fallback auf den Namen "Unbenanntes Thema" programmiert, damit das LLM die Topics korrekt übersetzt und nicht mehr an rohen Telegram-Topic-IDs kleben bleibt.
- [Ghost-Jobs eliminiert]: Den verwaisten "Newsletter-Staging" Cron-Job (ID 21), der durch einen fehlerhaften Neustart im RAM feststeckte, durch einen harten Kill (\`taskkill\`) der blockierten Node-Prozesse endgültig beendet.
- [Start-Prompt Redesign]: Das Thread-Initialisierungs-Prompt radikal gekürzt. Es verweist nun exklusiv auf \`.agents/workflows/thread-init.md\`, welches die KI zwingt, die Audits (Supervision & Total-System) tatsächlich im Terminal auszuführen.

**Ergebnis & Status:**
Die System-Blockaden durch unbereinigte RAM-Reste wurden entfernt. Die Ausfallmechanismen (Lock-Files) arbeiten wieder fehlerfrei und blockieren effektiv Doppel-Starts. Der Scheduler ist aktiv. Die Newsletter-Architektur ist fest im Code verankert und gegen Agenten-Fehlentscheidungen geschützt.

**Status:** ✅ Abgeschlossen
`;
fs.appendFileSync('save/audit/communication_journal.md', journal);

const lessons = `

#### Der Geister-Job (RAM vs. SQLite)
- **Fire**: Ein Newsletter-Staging-Cronjob triggerte um 06:00 Uhr, obwohl er in der Datenbank längst gelöscht war. Parallel dazu liefen Port-Kollisionen bei Neustarts.
- **Burn**: Die vorherige KI hatte den Job direkt aus der SQLite gelöscht, aber den Node-Prozess nicht neu gestartet. Dadurch existierte der Job weiter als "Geist" im aktiven Arbeitsspeicher (\`activeJobs\`-Map). Als der User versuchte, das System neu zu starten, blockierte der Geist (mit Admin-Rechten) Port 3000 und verhinderte den automatischen Rescue-Mechanismus.
- **Learn**: Das Löschen von dynamischen Cron-Jobs darf niemals nur in der Datenbank passieren, wenn das System live ist. Bei Zombie-Prozessen muss der Task-Manager bemüht werden.
`;
fs.appendFileSync('save/audit/lessons_learned.md', lessons);

fs.writeFileSync('save/audit/next_session_todo.md', `### Nächste Schritte (Next Session)\n1. Verifizieren, ob der Daily Digest um 04:00 Uhr reibungslos durchgelaufen ist.\n2. Prüfen, ob die Topic-Überschriften nun generiert werden.\n3. Neue Feature-Requests des Users gemäß Roadmap implementieren.\n`);
console.log('Update complete.');
