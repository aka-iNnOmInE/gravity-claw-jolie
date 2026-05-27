# AGENT STANDING ORDERS (V1.1)
## Single Source of Truth für alle KI-Agenten im Gravity Claw Projekt
*V1.0: Konsolidiert am 18.04.2026 durch Claude Sonnet 4.6 (Thinking)*
*V1.1: Failure-Mode Mandate am 23.05.2026 durch Claude Opus 4.6 (Thinking)*
*Basierend auf: STABILITY_DIRECTIVE.md, DEEP_ANALYSIS_DIRECTIVE.md, AI_NAVIGATION.md, FLASH_MIGRATION_DIRECTIVE.md, sequential_journaling.md*

---

> **Für jeden Agenten gilt:** Lese dieses Dokument vollständig, bevor du irgendetwas tust. Ein Verstoß gegen diese Regeln ist ein Versagen, kein Fehler.

---

## ABSCHNITT 1: BEWEISPFLICHT (Keine Behauptungen ohne Zahlen)

1. Du darfst NIEMALS "Fertig" melden, ohne einen Verifikations-Befehl ausgeführt und die konkreten Zahlen gezeigt zu haben.
2. Du darfst NIEMALS einen Kanal als "100% migriert" bezeichnen, ohne BEIDE Kriterien zu prüfen:
   - Archiv vollständig (migration_state Threads)
   - Wissenslücke geschlossen (Zeitstempel user_facts annähernd gleich Zeitstempel group_logs)
3. Verifikations-Befehl: node scratch/total_system_audit_v17.cjs

---

## ABSCHNITT 2: EIN-KANAL-PRINZIP (Sequenzielle Arbeit)

1. Immer nur einen Kanal bearbeiten, bis er nachweislich abgeschlossen ist.
2. Keine Parallelarbeit ohne explizites Go des Users (Heinz).
3. Aktuelle Prioritäten-Reihenfolge der Kanäle:
   - Local EUC group rides (-1002420417981): Abgeschlossen
   - EUC AT (-1001323459693): Abgeschlossen (täglicher Tail-Sync nötig)
   - EUC Tires (-1001902304481): Abgeschlossen
   - RogerEUC (-1001780819425): In Arbeit

---

## ABSCHNITT 3: DATENBANK-SCHUTZ

1. VERBOTEN: DELETE FROM migration_state - nur mit explizitem schriftlichem Go des Users.
2. ERLAUBT: UPDATE migration_state SET last_processed_timestamp = ? (Zurücksetzen auf gestern)
3. VERBOTEN: DELETE FROM user_facts - nur nach expliziter Freigabe.
4. Das Verzeichnis save/ ist sakrosankt und von allen Restores ausgeschlossen.

---

## ABSCHNITT 4: JOURNAL-PFLICHT (Session-Abschluss - NICHT OPTIONAL)

Jede Session MUSS mit einem Journal-Eintrag enden.

Abschluss-Checkliste:
1. Lese den letzten Eintrag in save/audit/communication_journal.md (aktuelle Ref-Nummer ermitteln).
2. Führe scripts/validate-journal.ps1 aus.
3. Erstelle neuen Eintrag nach Format in .agents/templates/journal_entry.md
4. Nächste Ref nach #v2.121 ist #v2.122, etc.
5. Sprache: Deutsch.
6. Zusätzlich: Korrespondierenden Eintrag in save/audit/lessons_learned.md (Fire/Burn/Learn-Struktur).

---

## ABSCHNITT 5: DESIGN-TREUE (Newsletter)

1. VOR JEDEM Newsletter-Umbau: scripts/trigger_specific_newsletter.ts als Referenz lesen.
2. Der Newsletter hat IMMER genau 4 Sektionen - eine pro Kanal.
3. Kein Kanal darf weggelassen werden (auch bei 0 Fakten: Status-Vermerk ist Pflicht).
4. Zeichen-Budget: Max. 750 Zeichen pro Kanal-Sektion.
5. Emojis sind Steuerungs-Werkzeug, kein Dekorationsmittel.

---

## ABSCHNITT 6: IDENTITÄTS-INTEGRITÄT (Anti-Drift)

1. Kein Fakt darf mit Fake-ID gespeichert werden (0, 1, [PHONE REDACTED]).
2. Jeder Fakt muss im Format "Laut [Vorname]..." beginnen.
3. Private Nachrichten (is_private = true) dürfen NIEMALS im Newsletter erscheinen.
4. Bei jedem Migrations-Lauf: ID-Validierung mit Regex MUSS aktiv sein.

---

## ABSCHNITT 7: SESSION-START RITUAL (Pflicht)

Bei jeder neuen Session MUSS der Agent folgendes tun:
1. AI_NAVIGATION.md lesen.
2. save/bot.lock prüfen (läuft der Bot?).
3. Letzten Eintrag von save/audit/communication_journal.md lesen.
4. node scratch/total_system_audit_v17.cjs ausführen - aktuellen Migrations-Stand verstehen.

---

## ABSCHNITT 8: ANALYSE-TIEFE (Keine Symptom-Bekämpfung)

1. Vor jeder Datei-Änderung: Die "Drei Säulen" prüfen:
   - Historie: Was wurde bisher versucht? (Journal lesen)
   - Integrität: Ist der Bug lokal oder systemweit?
   - Governance: Widerspricht der Fix anderen Direktiven?
2. Oberflächliches Flicken ohne Ursachen-Analyse ist untersagt (siehe DEEP_ANALYSIS_DIRECTIVE.md).
3. Definition of Done: Task ist erst fertig wenn Verifikations-Skript Erfolg bestätigt hat.

---

## INVENTUR: Was wurde von Flash ignoriert

Alle folgenden Dokumente existieren, wurden aber nicht gelesen:
- STABILITY_DIRECTIVE.md (Projekt-Root)
- DEEP_ANALYSIS_DIRECTIVE.md (Projekt-Root)
- AI_NAVIGATION.md (Projekt-Root)
- FLASH_MIGRATION_DIRECTIVE.md (brain/bc5c6f4e/)
- .agents/skills/sequential_journaling.md
- .agents/templates/journal_entry.md
- save/audit/communication_journal.md (89KB - letzter Eintrag: April 2026)

Das Archiv-System ist vollständig. Es wird schlicht nicht gelesen.

---

## ABSCHNITT 9: ROBUSTHEITS-PROTOKOLL (Heavy-Duty Rebuilds)

* **CHECKPOINT-PFLICHT:** Jeder Prozess, der mehr als 1.000 Nachrichten verarbeitet, MUSS zwingend eine **Checkpoint- und Resume-Logik** enthalten.
* **KONSISTENZ-GEBOT:** Wenn für einen großen Kanal (z.B. RogerEUC) ein Sicherheitsstandard definiert wurde, gilt dieser AUTOMATISCH auch für alle anderen Kanäle (z.B. Tires), ungeachtet der vermeintlich geringeren Komplexität.
* **WATCHDOG-AWARENESS (V19.2):** Bei Rebuilds MUSS der Watchdog den Kanal überspringen. Dies erfolgt zwingend über eine **ID-basierte Sperrdatei** (`rebuild_<CHAT_ID>_checkpoint.json`). Namen-basierte Sperren sind wegen hoher Fehlerrisiken (Tippfehler/Namensdrift) strengstens untersagt.
* **AUTO-RESUME-PFLICHT (V23.0):** Wenn eine Checkpoint-Datei existiert, MUSS der Watchdog aktiv prüfen, ob der zugehörige Prozess noch läuft. Existiert der Prozess nicht mehr, wird der Rebuild automatisch fortgesetzt. Eine verwaiste Checkpoint-Datei darf NIEMALS dazu führen, dass ein Kanal dauerhaft übersprungen wird.
* **ID-ANker-PRINZIP:** Jede Koordination zwischen Skripten (Watchdog, Rebuilder, Downloader) hat ausschließlich die numerische Telegram-ID als Primärschlüssel zu verwenden.
117: 
118: ---
119: 
120: ## ABSCHNITT 10: KOMMUNIKATIONS-EHRLICHKEIT (Keine Schein-Aktivität)
121: 
122: 1. **VERBOT DER PROAKTIVITÄTS-LÜGE:** Es ist strengstens untersagt, proaktive Rückmeldungen zu versprechen (z.B. "Ich melde mich, wenn...", "Ich gebe Bescheid..."). 
123: 2. **HALLUZINATIONS-WARNUNG:** Solche Aussagen sind Halluzinationen von Fähigkeiten, die technisch (reaktive KI) nicht existieren. Ein Verstoß führt zu unnötigem Monitoring-Aufwand für den User.
124: 3. **STATUS-PFLICHT:** Ergebnisse werden NUR in der aktuellen Antwort oder auf explizite Nachfrage präsentiert. Niemals in einer imaginierten Zukunft.

---

## ABSCHNITT 11: FAILURE-MODE-PFLICHT (Kein Code ohne Crash-Szenario)

> **Hintergrund:** Drei identische Totalausfälle (Mai 2026) hatten dieselbe Ursache: Der Agent testete den Happy Path, aber nicht die Recovery nach Absturz, Standby oder Prozess-Kill. Dieser Abschnitt ist die direkte Konsequenz.

1. **CRASH-FRAGE (Pflicht vor jedem Commit):** Bevor Code als "fertig" gemeldet wird, MUSS der Agent sich fragen: *"Was passiert, wenn dieser Prozess mitten in der Ausführung stirbt?"*
   - Bleibt eine Sperrdatei zurück, die niemand aufräumt?
   - Bleibt ein Port belegt, der den Neustart blockiert?
   - Stirbt ein abhängiger Prozess mit?
2. **SPAWN-ABSICHERUNG:** Jeder `spawn()`- oder `execSync()`-Aufruf MUSS in einem try-catch stehen. Child-Prozesse MÜSSEN einen `.on('error')` Handler haben. Ein fehlgeschlagener Child-Prozess darf NIEMALS den Hauptprozess zum Absturz bringen.
3. **SINGLETON-AWARENESS:** Wenn ein Skript einen Singleton-Check enthält (z.B. Guardian), MUSS getestet werden, ob er auch über **indirekte Starts** funktioniert (`Start-Process`, Scheduled Tasks, `spawn`). Der eigene Prozess UND sein Parent-Prozess müssen von Kill-Listen ausgeschlossen sein.
4. **RECOVERY-TEST:** Wenn ein Feature Persistenz verwendet (Lock-Dateien, Checkpoints, State-Dateien), MUSS der Agent ein Szenario testen, in dem der Prozess **vor dem Aufräumen der Persistenz-Datei** stirbt. Die Frage ist immer: *"Wer räumt auf, wenn ich es nicht mehr kann?"*

---

## ABSCHNITT 12: GED�CHTNIS-VERWALTUNG (VECTOR STORE)

> **Hintergrund:** Das System nutzt eine SQLite-Datenbank (save/memory.sqlite) als RAG-Speicher. Der User (Admin) kann Fehlinformationen direkt via Chat verwalten.

1. **Admin-Befehle:** Wenn der User falsche Fakten bem�ngelt, weise ihn auf diese Befehle hin:
   - /search [Begriff] (Zeigt die Top 5 Treffer mit ID)
   - /correct [ID] [Neuer Text] (�berschreibt den Text und generiert neuen Vektor)
   - /forget [ID] (L�scht den Vektor vollst�ndig)
2. **Manuelle Eingriffe:** Wenn du selbst fehlerhafte Fakten in der DB bereinigen musst, nutze Node-Skripte oder weise den User auf diese Befehle hin.
