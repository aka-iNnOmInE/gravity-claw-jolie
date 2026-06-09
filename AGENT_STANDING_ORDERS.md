# AGENT STANDING ORDERS (V1.1)
## Single Source of Truth fÃ¼r alle KI-Agenten im Gravity Claw Projekt
*V1.0: Konsolidiert am 18.04.2026 durch Claude Sonnet 4.6 (Thinking)*
*V1.1: Failure-Mode Mandate am 23.05.2026 durch Claude Opus 4.6 (Thinking)*
*Basierend auf: STABILITY_DIRECTIVE.md, DEEP_ANALYSIS_DIRECTIVE.md, AI_NAVIGATION.md, FLASH_MIGRATION_DIRECTIVE.md, sequential_journaling.md*

---

> **FÃ¼r jeden Agenten gilt:** Lese dieses Dokument vollstÃ¤ndig, bevor du irgendetwas tust. Ein VerstoÃŸ gegen diese Regeln ist ein Versagen, kein Fehler.

---

## ABSCHNITT 1: BEWEISPFLICHT (Keine Behauptungen ohne Zahlen)

1. Du darfst NIEMALS "Fertig" melden, ohne einen Verifikations-Befehl ausgefÃ¼hrt und die konkreten Zahlen gezeigt zu haben.
2. Du darfst NIEMALS einen Kanal als "100% migriert" bezeichnen, ohne BEIDE Kriterien zu prÃ¼fen:
   - Archiv vollstÃ¤ndig (migration_state Threads)
   - WissenslÃ¼cke geschlossen (Zeitstempel user_facts annÃ¤hernd gleich Zeitstempel group_logs)
3. Verifikations-Befehl: node scratch/total_system_audit_v17.cjs

---

## ABSCHNITT 2: EIN-KANAL-PRINZIP (Sequenzielle Arbeit)

1. Immer nur einen Kanal bearbeiten, bis er nachweislich abgeschlossen ist.
2. Keine Parallelarbeit ohne explizites Go des Users (Heinz).
3. Aktuelle PrioritÃ¤ten-Reihenfolge der KanÃ¤le:
   - Local EUC group rides (-1002420417981): Abgeschlossen
   - EUC AT (-1001323459693): Abgeschlossen (tÃ¤glicher Tail-Sync nÃ¶tig)
   - EUC Tires (-1001902304481): Abgeschlossen
   - RogerEUC (-1001780819425): In Arbeit

---

## ABSCHNITT 3: DATENBANK-SCHUTZ

1. VERBOTEN: DELETE FROM migration_state - nur mit explizitem schriftlichem Go des Users.
2. ERLAUBT: UPDATE migration_state SET last_processed_timestamp = ? (ZurÃ¼cksetzen auf gestern)
3. VERBOTEN: DELETE FROM user_facts - nur nach expliziter Freigabe.
4. Das Verzeichnis save/ ist sakrosankt und von allen Restores ausgeschlossen.

---

## ABSCHNITT 4: JOURNAL-PFLICHT (Session-Abschluss - NICHT OPTIONAL)

Jede Session MUSS mit einem Journal-Eintrag enden.

Abschluss-Checkliste:
1. Lese den letzten Eintrag in save/audit/communication_journal.md (aktuelle Ref-Nummer ermitteln).
2. FÃ¼hre scripts/validate-journal.ps1 aus.
3. Erstelle neuen Eintrag nach Format in .agents/templates/journal_entry.md
4. NÃ¤chste Ref nach #v2.121 ist #v2.122, etc.
5. Sprache: Deutsch.
6. ZusÃ¤tzlich: Korrespondierenden Eintrag in save/audit/lessons_learned.md (Fire/Burn/Learn-Struktur).

---

## ABSCHNITT 5: DESIGN-TREUE (Newsletter)

1. VOR JEDEM Newsletter-Umbau: scripts/trigger_specific_newsletter.ts als Referenz lesen.
2. Der Newsletter hat IMMER genau 4 Sektionen - eine pro Kanal.
3. Kein Kanal darf weggelassen werden (auch bei 0 Fakten: Status-Vermerk ist Pflicht).
4. Zeichen-Budget: Max. 750 Zeichen pro Kanal-Sektion.
5. Emojis sind Steuerungs-Werkzeug, kein Dekorationsmittel.
6. ARCHITEKTUR-GEBOT: Alle Prompts, Layout-Regeln und Extraktions-Vorgaben (z.B. Vornamen-Zwang) für den Newsletter liegen ZWINGEND und ZENTRALISIERT in den ersten 50 Zeilen der Datei src/daily_digest.ts. Der SummaryService darf keine hardcodierten Newsletter-Regeln enthalten!

---

## ABSCHNITT 6: IDENTITÃ„TS-INTEGRITÃ„T (Anti-Drift)

1. Kein Fakt darf mit Fake-ID gespeichert werden (0, 1, [PHONE REDACTED]).
2. Jeder Fakt muss im Format "Laut [Vorname]..." beginnen.
3. Private Nachrichten (is_private = true) dÃ¼rfen NIEMALS im Newsletter erscheinen.
4. Bei jedem Migrations-Lauf: ID-Validierung mit Regex MUSS aktiv sein.

---

## ABSCHNITT 7: SESSION-START RITUAL (Pflicht)

Bei jeder neuen Session MUSS der Agent folgendes tun:
1. AI_NAVIGATION.md lesen.
2. save/bot.lock prüfen (läuft der Bot? Heartbeat frisch?).
3. save/watchdog.pid prüfen (läuft der Watchdog?).
4. Letzten Eintrag von save/audit/communication_journal.md lesen.
5. node scratch/supervision_audit.cjs ausführen - Überwachungskette validieren.
6. node scratch/total_system_audit_v17.cjs ausführen - aktuellen Migrations-Stand verstehen.

---

## ABSCHNITT 8: ANALYSE-TIEFE (Keine Symptom-BekÃ¤mpfung)

1. Vor jeder Datei-Ã„nderung: Die "Drei SÃ¤ulen" prÃ¼fen:
   - Historie: Was wurde bisher versucht? (Journal lesen)
   - IntegritÃ¤t: Ist der Bug lokal oder systemweit?
   - Governance: Widerspricht der Fix anderen Direktiven?
2. OberflÃ¤chliches Flicken ohne Ursachen-Analyse ist untersagt (siehe DEEP_ANALYSIS_DIRECTIVE.md).
3. Definition of Done: Task ist erst fertig wenn Verifikations-Skript Erfolg bestÃ¤tigt hat.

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

Das Archiv-System ist vollstÃ¤ndig. Es wird schlicht nicht gelesen.

---

## ABSCHNITT 9: ROBUSTHEITS-PROTOKOLL (Heavy-Duty Rebuilds)

* **CHECKPOINT-PFLICHT:** Jeder Prozess, der mehr als 1.000 Nachrichten verarbeitet, MUSS zwingend eine **Checkpoint- und Resume-Logik** enthalten.
* **KONSISTENZ-GEBOT:** Wenn fÃ¼r einen groÃŸen Kanal (z.B. RogerEUC) ein Sicherheitsstandard definiert wurde, gilt dieser AUTOMATISCH auch fÃ¼r alle anderen KanÃ¤le (z.B. Tires), ungeachtet der vermeintlich geringeren KomplexitÃ¤t.
* **WATCHDOG-AWARENESS (V19.2):** Bei Rebuilds MUSS der Watchdog den Kanal Ã¼berspringen. Dies erfolgt zwingend Ã¼ber eine **ID-basierte Sperrdatei** (`rebuild_<CHAT_ID>_checkpoint.json`). Namen-basierte Sperren sind wegen hoher Fehlerrisiken (Tippfehler/Namensdrift) strengstens untersagt.
* **AUTO-RESUME-PFLICHT (V23.0):** Wenn eine Checkpoint-Datei existiert, MUSS der Watchdog aktiv prÃ¼fen, ob der zugehÃ¶rige Prozess noch lÃ¤uft. Existiert der Prozess nicht mehr, wird der Rebuild automatisch fortgesetzt. Eine verwaiste Checkpoint-Datei darf NIEMALS dazu fÃ¼hren, dass ein Kanal dauerhaft Ã¼bersprungen wird.
* **ID-ANker-PRINZIP:** Jede Koordination zwischen Skripten (Watchdog, Rebuilder, Downloader) hat ausschlieÃŸlich die numerische Telegram-ID als PrimÃ¤rschlÃ¼ssel zu verwenden.
117: 
118: ---
119: 
120: ## ABSCHNITT 10: KOMMUNIKATIONS-EHRLICHKEIT (Keine Schein-AktivitÃ¤t)
121: 
122: 1. **VERBOT DER PROAKTIVITÃ„TS-LÃœGE:** Es ist strengstens untersagt, proaktive RÃ¼ckmeldungen zu versprechen (z.B. "Ich melde mich, wenn...", "Ich gebe Bescheid..."). 
123: 2. **HALLUZINATIONS-WARNUNG:** Solche Aussagen sind Halluzinationen von FÃ¤higkeiten, die technisch (reaktive KI) nicht existieren. Ein VerstoÃŸ fÃ¼hrt zu unnÃ¶tigem Monitoring-Aufwand fÃ¼r den User.
124: 3. **STATUS-PFLICHT:** Ergebnisse werden NUR in der aktuellen Antwort oder auf explizite Nachfrage prÃ¤sentiert. Niemals in einer imaginierten Zukunft.

---

## ABSCHNITT 11: FAILURE-MODE-PFLICHT (Kein Code ohne Crash-Szenario)

> **Hintergrund:** Drei identische TotalausfÃ¤lle (Mai 2026) hatten dieselbe Ursache: Der Agent testete den Happy Path, aber nicht die Recovery nach Absturz, Standby oder Prozess-Kill. Dieser Abschnitt ist die direkte Konsequenz.

1. **CRASH-FRAGE (Pflicht vor jedem Commit):** Bevor Code als "fertig" gemeldet wird, MUSS der Agent sich fragen: *"Was passiert, wenn dieser Prozess mitten in der AusfÃ¼hrung stirbt?"*
   - Bleibt eine Sperrdatei zurÃ¼ck, die niemand aufrÃ¤umt?
   - Bleibt ein Port belegt, der den Neustart blockiert?
   - Stirbt ein abhÃ¤ngiger Prozess mit?
2. **SPAWN-ABSICHERUNG:** Jeder `spawn()`- oder `execSync()`-Aufruf MUSS in einem try-catch stehen. Child-Prozesse MÃœSSEN einen `.on('error')` Handler haben. Ein fehlgeschlagener Child-Prozess darf NIEMALS den Hauptprozess zum Absturz bringen.
3. **SINGLETON-AWARENESS:** Wenn ein Skript einen Singleton-Check enthÃ¤lt (z.B. Guardian), MUSS getestet werden, ob er auch Ã¼ber **indirekte Starts** funktioniert (`Start-Process`, Scheduled Tasks, `spawn`). Der eigene Prozess UND sein Parent-Prozess mÃ¼ssen von Kill-Listen ausgeschlossen sein.
4. **RECOVERY-TEST:** Wenn ein Feature Persistenz verwendet (Lock-Dateien, Checkpoints, State-Dateien), MUSS der Agent ein Szenario testen, in dem der Prozess **vor dem AufrÃ¤umen der Persistenz-Datei** stirbt. Die Frage ist immer: *"Wer rÃ¤umt auf, wenn ich es nicht mehr kann?"*

---

## ABSCHNITT 12: GEDÄCHTNIS-VERWALTUNG (VECTOR STORE)

> **Hintergrund:** Das System nutzt eine SQLite-Datenbank (save/memory.sqlite) als RAG-Speicher. Der User (Admin) kann Fehlinformationen direkt via Chat verwalten.

1. **Admin-Befehle:** Wenn der User falsche Fakten bemängelt, weise ihn auf diese Befehle hin:
   - /search [Begriff] (Zeigt die Top 5 Treffer mit ID)
   - /correct [ID] [Neuer Text] (Überschreibt den Text und generiert neuen Vektor)
   - /forget [ID] (Löscht den Vektor vollständig)
2. **Manuelle Eingriffe:** Wenn du selbst fehlerhafte Fakten in der DB bereinigen musst, nutze Node-Skripte oder weise den User auf diese Befehle hin.

---

## ABSCHNITT 13: ÄNDERUNGS-FOLGENABSCHÄTZUNG (Kein Format ohne Consumer-Check)

> **Hintergrund:** Mehrfach wurden Datenformate oder Konventionen geändert (Ref-Suffixe, Versionsschema, Config-Strukturen), ohne die Skripte und Validatoren zu aktualisieren, die diese Formate konsumieren. Das Ergebnis waren stille Validierungsfehler, die erst Wochen später auffielen.

1. **CONSUMER-FRAGE (Pflicht vor jeder Konventions-Änderung):** Bevor ein Datenformat, eine Namenskonvention oder eine Dateistruktur geändert wird, MUSS der Agent fragen: *"Welche Skripte, Validatoren oder Prozesse lesen dieses Format?"*
   - Betrifft insbesondere: Ref-Nummern, Dateinamen, JSON-Schemas, Markdown-Strukturen (### Header), Lock-Dateien, Config-Objekte.
   - Ein grep über das Projekt nach dem betroffenen Pattern ist PFLICHT.
2. **PRODUZENT-KONSUMENT-PRINZIP:** Wer ein Format ändert, ist dafür verantwortlich, ALLE Konsumenten anzupassen. "Ich habe nur die Daten geschrieben, das Skript ist nicht mein Problem" ist kein gültiges Argument.
3. **VALIDIERUNGS-SYMMETRIE:** Wenn ein Validator existiert (validate_rca.cjs, validate-journal.ps1), dann MUSS jede neue Konvention, die in den validierten Dateien eingeführt wird, ZUERST im Validator abgebildet werden, BEVOR sie in die Daten geschrieben wird. Reihenfolge: Validator → Daten, niemals umgekehrt.
4. **BEKANNTE ABHÄNGIGKEITEN (Referenz-Register):**
   - communication_journal.md → validate-journal.ps1, validate_rca.cjs
   - lessons_learned.md → validate_rca.cjs
   - channel_manifest.json → total_system_audit_v17.cjs, migration_watchdog.ts
   - bot.lock → guardian.ps1, Session-Start-Ritual (Abschnitt 7)
   - supervision_manifest.json → guardian.ps1, supervision_audit.cjs
   Dieses Register ist bei jeder neuen Abhängigkeit zu erweitern.

---

## ABSCHNITT 14: PROZESS-REGISTRIERUNGSPFLICHT (Kein Hintergrundprozess ohne Aufpasser)

> **Hintergrund:** Der Migration-Watchdog starb am 27.05.2026 und wurde 10 Tage nicht neu gestartet, weil der Guardian nur den Bot-Prozess kannte. Die Überwachungskette hatte eine strukturelle Lücke.

1. **MANIFEST-PFLICHT:** Jeder kritische Hintergrundprozess (Bot, Watchdog, Rebuilder, etc.) MUSS im `save/supervision_manifest.json` registriert sein. Der Guardian V25.0 iteriert über dieses Manifest und überwacht NUR registrierte Prozesse.
2. **KEINE HARDCODIERUNG:** Neue Prozesse dürfen NICHT durch Code-Änderungen im Guardian hinzugefügt werden. Stattdessen: Manifest-Eintrag erstellen → Guardian erkennt automatisch.
3. **AUDIT-PFLICHT:** Bei jedem Session-Start MUSS `node supervision_audit.cjs` ausgeführt werden (ergänzend zu `total_system_audit_v17.cjs`).
4. **CRASH-FRAGE (Erweiterung von Abschnitt 11):** Die Frage „Wer überwacht diesen Prozess?" ist jetzt Teil der Crash-Frage. Wenn die Antwort „Niemand" lautet, ist der Prozess nicht deploybar.
