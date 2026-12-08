# 🛡️ LESSONS LEARNED MASTER ARCHIVE (RCA)
Dieses Dokument ist das offizielle Gedächtnis des Projekts Gravity Claw. Es ist gemäß STABILITY DIRECTIVE (Section 6) ein "Append-Only" Dokument. Bestehende Einträge dürfen nicht gelöscht oder inhaltlich verändert werden.

---

### [Ref: #v1.0001] Foundation: Erste OpenRouter-Struktur
- **Datum**: 10.03.2026
- **Ursache**: Initiales Setup der KI-Infrastruktur.
- **Auswirkung**: Grundsteinlegung für die Kommunikation.
- **Lektion**: Eine saubere, versionierte Grundstruktur ist die Basis für alle künftigen Governance-Schritte.

### [Ref: #v1.0002] Connectivity: Telegram & MTProto-Hürden
- **Ursache**: Notwendigkeit der Authentifizierung via Bot-Token und Session-String.
- **Auswirkung**: Empfang von Updates wurde ermöglicht.
- **Lektion**: Die Trennung von Token (Download-Fallback) und Session (Userbot) ist für die Stabilität essentiell.

### [Ref: #v1.0003] Troubleshooting: Das Rätsel der "0 Messages"
- **Ursache**: Polling-Loop erkannte Nachrichten, konnte sie aber nicht verarbeiten (Cache-Issue).
- **Auswirkung**: Bot reagierte nicht auf neue Nachrichten.
- **Lektion**: Erzwinge beim Start immer eine Cache-Synchronisierung (`getDialogs`), um "ghosted" Nachrichten zu vermeiden.

### [Ref: #v1.0004] Reliability: Der Modell-Testing-Marathon
- **Ursache**: Variierende API-Schemas verschiedener Anbieter (OpenAI, Anthropic).
- **Auswirkung**: Sporadische 400er Fehler bei Modellwechseln.
- **Lektion**: Implementiere einen robusten Schema-Adapter, der flexibel auf unterschiedliche API-Antworten reagiert.

### [Ref: #v1.0005] Feature: Das "Self-Healing" System
- **Ursache**: Instabilität einzelner Modelle bei OpenRouter.
- **Auswirkung**: Verbindungsabbrüche im Nutzerdialog.
- **Lektion**: Ein automatisierter Fallback-Mechanismus (Retry-Logik) erhöht die gefühlte Verfügbarkeit massiv.

### [Ref: #v1.0006] Innovation: Das "Event-Merging"
- **Ursache**: Fragmentierte Antworten bei Zusendung von Text + Bild.
- **Auswirkung**: Unübersichtliche Chatverläufe und doppelte API-Kosten.
- **Lektion**: Nutze einen Akkumulator (`MessageCongregator`), um zusammengehörige Medien-Events zeitlich zu bündeln.

### [Ref: #v1.0007] Intelligence: Vector Memory & Abkürzungs-Logik
- **Ursache**: Verlust von Kontext über Sessions hinweg.
- **Auswirkung**: "Amnesie" des Bots bei spezifischen Nutzer-Vorlieben.
- **Lektion**: Ein SQLite-basiertes Vektor-Gedächtnis erlaubt eine personalisierte und persistente Nutzererfahrung.

### [Ref: #v1.0008] Multimedia: Voice-to-Text & TTS-Feinschliff
- **Ursache**: Wunsch nach barrierefreier und natürlicher Kommunikation.
- **Auswirkung**: Ermöglichung von Sprachsteuerung und Audio-Antworten.
- **Lektion**: Latenz ist bei Voice alles. Nutze spezialisierte APIs (Groq Whisper) für Echtzeit-Feeling.

### [Ref: #v1.0009] The VoIP Struggle: Die Nacht der "struct.error"
- **Ursache**: Fehlerhafte binäre Packung von Session-Daten im Python-Sidecar.
- **Auswirkung**: VoIP-Module konnten sich nicht bei Telegram authentifizieren.
- **Lektion**: Binäre Protokolldaten erfordern extreme Präzision bei der Typ-Konvertierung zwischen JS und Python.

### [Ref: #v1.0010] Transition: Das große Telethon-Refactoring
- **Ursache**: Instabilität von Pyrogram bei Voice-Calls.
- **Auswirkung**: Migration der gesamten VoIP-Infrastruktur auf Telethon.
- **Lektion**: Wähle Bibliotheken nach ihrer Stabilität im Ziel-Szenario, nicht nach initialer Einfachheit.

### [Ref: #v1.0011] Hotfix: Supergroup Signaling & Cron-Collisionen
- **Ursache**: Gleichzeitiger Start von automatisierten und manuellen Tasks.
- **Auswirkung**: Antwort-Durchmischung und Fehltrigger in Gruppen.
- **Lektion**: Implementiere Spacing und Priorisierung für automatisierte Jobs, um Kollisionen zu verhindern.

### [Ref: #v1.0012] Architecture: Direkte Google Gemini Integration
- **Ursache**: Kosten- und Performance-Optimierung.
- **Auswirkung**: Umgehung von Drittanbietern für mehr Speed.
- **Lektion**: Native Integrationen sind wartungsintensiver, bieten aber die höchste Kontrolle und Performance.

### [Ref: #v1.0013] Geographie: Google Maps Toolkit & Spatial Intelligence
- **Ursache**: Erweiterung des Bots um räumliche Intelligenz.
- **Auswirkung**: Fähigkeit, lokale Filialen und Orte zu finden.
- **Lektion**: Tool-basierte Funktionserweiterungen machen den Bot zum praktischen Alltagsassistenten.

### [Ref: #v2.0001] Investigation: Der "Gap" im Polling
- **Ursache**: Sporadische Aussetzer der Update-Events.
- **Auswirkung**: Bot wirkte offline, obwohl der Prozess lief.
- **Lektion**: Traue niemals nur einer Event-Quelle. Implementiere proaktive Checks für die Verbindung.

### [Ref: #v2.0002] Feature: Flexible Gruppensuche (EUC AT)
- **Ursache**: Fehlerhaftes Matching bei ungenauen Gruppenbezeichnungen.
- **Auswirkung**: Tools fanden Zielchats nicht.
- **Lektion**: Nutze Fuzzy-Matching oder Keyword-Suche statt exakter String-Vergleiche für IDs und Namen.

### [Ref: #v2.0003] Debugging: Die tiefe Diagnose (PollDiag)
- **Ursache**: Fehlende Transparenz über den internen Status der Socket-Verbindung.
- **Auswirkung**: Lange Fehlersuche bei Verbindungsabbrüchen.
- **Lektion**: Baue Diagnose-Tools ("Forensics") direkt in das System ein, um im Fehlerfall sofort Daten zu haben.

### [Ref: #v2.0004] Testing: Isolation des Problems (sync_test.ts)
- **Ursache**: Unklarheit über den Ort des Nachrichtenverlusts.
- **Auswirkung**: Systematische Untersuchung der MTProto-Cache-Synchronität.
- **Lektion**: Isoliere Probleme in minimalen Test-Skripten, statt im komplexen Hauptprozess zu raten.

### [Ref: #v2.0005] Resolution: Der Screenshot-Bug (Medien-Klassifizierung)
- **Ursache**: Filter-Logik erwartete Text; reine Bild-Nachrichten wurden ignoreriert.
- **Auswirkung**: Nachrichtenverlust bei Zusendung von Screenshots ohne Kommentar.
- **Lektion**: Ein Event kann mehrere Daten-Typen haben. Prüfe immer alle potenziellen Inhaltschips (Text, Media).

### [Ref: #v2.0006] Restoration: Finaler Fix (ID 1538)
- **Ursache**: Kumulierte Fehler in der Entity-Verwaltung.
- **Auswirkung**: Bestätigung der Wiederherstellung durch Testnachricht 1538.
- **Lektion**: Nach einer großen Reparatur ist eine formale End-to-End Verifizierung unumgänglich.

---
*(Wiederherstellung: v2.0007 bis v2.0029 - Die Härtungsphase)*

### [Ref: #v2.0007] Stability: Protocol Shield Implementation
- **Ursache**: Abstürze bei Kanal-Migrationen durch fehlerhafte Story-Events.
- **Effekt**: Implementierung von Try-Catch-Filtern im GramJS-Core-Listener.
- **Lektion**: Drittanbieter-Bibliotheken müssen gegen unerwartete Upstream-Events ("Edge Cases") abgeschirmt werden.

### [Ref: #v2.0011] Reflection: Das "Ultradetaillierte" Journal
- **Ursache**: Notwendigkeit einer forensisch sauberen Projekthistorie.
- **Effekt**: Einführung des Unified Journaling Standard.
- **Lektion**: Dokumentation ist keine Last, sondern die einzige Versicherung gegen systemische "Amnesie".

### [Ref: #v2.0019] Reliability: Kanal-Isolation & Polling-Cleanup
- **Ursache**: Vermischung von Updates aus verschiedenen Supergroups.
- **Effekt**: Implementierung der isolierten Channel-Listener.
- **Lektion**: In MTProto-Umgebungen ist die strikte Trennung von Entity-Events der Schlüssel zur Fehlerfreiheit.

---
*(Zentraler Block: v2.0030 bis v2.0071 - Dashboard & Governance)*

### [Ref: #v2.0030] Forensic Audit: Stabilisierung 2.0 & Asynch-Refactoring
- **Ursache**: Massiver System-Freeze (92 Min.) durch synchrone `execSync` Aufrufe.
- **Lektion**: Nutze in Node.js niemals synchrone Befehle für langlaufende E/A-Operationen.

### [Ref: #v2.0031] Triple-Layer Stability & Sentinel Audit (v6.1)
- **Ursache**: SQLite-Deadlocks blockierten den `/status` Befehl.
- **Maßnahme**: Einführung von `timeout: 5000` und RAID-ähnlicher Redundanz für Metriken.
- **Lektion**: Redundante Zugriffsstrategien sind bei SQLite-Datenbanken unter Last unumgänglich.

### [Ref: #v2.0032] Newsletter Governance & "Singular Truth"
- **Ursache**: Halluzinationen durch widersprüchliche Kanaldaten.
- **Maßnahme**: Zentralisierung aller Regeln in `src/newsletter_governance.ts`.
- **Lektion**: KI-Modelle benötigen eine "Sovereign Truth" im Code, um gegen kognitiven Drift immun zu sein.

### [Ref: #v2.0033] Persona Restoration & Identity Hub
- **Ursache**: "Kalter" Tonfall der KI nach einem Modellwechsel.
- **Effekt**: Kopplung aller LLM-Calls an den Identity Hub der `memory.sqlite`.
- **Lektion**: Identität ist ein Datenattribut. Soul and Logic must balance.

### [Ref: #v2.0034] Professional Dashboard Overhaul (v1.0)
- **Ursache**: Visuelle Überlastung im Dashboard.
- **Effekt**: Migration auf Slate/Indigo Sidebar-Architektur.
- **Lektion**: Klare Layout-Constraints erhöhen die Betriebssicherheit.

### [Ref: #v2.0035] Governance: 5-Tier Journaling & Strategischer Dialog
- **Anliegen**: Strukturierung der Kommunikation für Langzeitprojekte.
- **Lektion**: Ein hierarchisches Protokoll (Journal -> RCA -> Plan) erlaubt präzise Handover zwischen Agenten.

### [Ref: #v2.0045] Governance: Journal Integrity Guard (Hard-Guard)
- **Ursache**: Versehentliche Modifikation der Projekthistorie.
- **Effekt**: Implementierung von `validate-journal.ps1`.
- **Lektion**: Integrität muss automatisiert geprüft werden, Vertrauen reicht bei komplexen Logbucheinträgen nicht aus.

---
*(Mittlere Phase: v2.0060 bis v2.100)*

### [Ref: #v2.0062] Governance: JDS Adoption & Logic Reference
- **Ursache**: Einführung des Jolie Development Standard (JDS).
- **Lektion**: Jede Design-Entscheidung muss eine logische Referenz (Traceability) haben.

### [Ref: #v2.0065] Robustness: Fail-Safe Status Reporting
- **Ursache**: Abstürze durch Log-Dateisperren.
- **Lektion**: Infrastruktur-Tools dürfen den Hauptprozess niemals stoppen. Try-Catch Isolation für alle E/A.

### [Ref: #v2.0069] UI: Professional Layout Management (Snapshots)
- **Ursache**: Wunsch nach persistenten User-Setups am Dashboard.
- **Lektion**: Flexibilität schlägt Starrheit. "Sichere Häfen" (Favorites) erhöhen die User-Resilience.

### [Ref: #v2.0070] Intelligence: Autonomous Model Scouting
- **Ursache**: Effizienzdruck bei KI-Modellkosten.
- **Lektion**: KI-Modelle haben "Tagesformen". Ein autonomer Scout ist für ein robustes Failover-System alternativlos.

---
*(Neuere Geschichte: v2.106 bis v12.x)*

### [Ref: #v2.116] GridStack v10 Dimension-Bug (0x0)
- **Ursache**: Render-Fehler in inaktiven Tabs (display: none).
- **Lösung**: Umstellung auf 12-Spalten-Grid und Tab-init Hoisting.

### [Ref: #v2.118] The Guardian: Zombie Trap
- **Ursache**: Watchdog vertraute blind `Get-Process`.
- **Lektion**: Ein Watchdog muss Aktivitäts-Probes (Logs) nutzen, um "leblose" Prozesse sicher zu identifizieren.

### [Ref: #v2.120] Forensischer Kommunikations-Audit (Meta-Analyse)
- **Befund**: "False Completion Routine" war Hauptursache für Zeitverlust.
- **Maßnahme**: Einführung des Diligence Protocols (Checkliste vor Abschluss).

### [Ref: #v12.2] Port-Management: Aggressive PID-Cleaning
- **Ursache**: Port 3000 Blockade durch Geisterprozesse.
- **Lektion**: Auf Windows können mehrere Prozesse denselben Port binden. Ein Force-Kill muss iterativ alle PIDs terminieren.

### [Ref: #v12.4] Socio-Technical Dependencies: Permission-Blocking
- **Ursache**: Stalled Migration durch fehlendes `backgroundScoutingEnabled` Flag.
- **Lektion**: Technische Brillanz scheitert an administrativen SOPs. Validiere immer die gesamte Berechtigungskette.

### [Ref: #v1.0057] Sovereign System Hardening (V17.1)
- **Datum**: 20.04.2026
- **Fire**: Identity-Loss durch NULL-IDs im Log-Stream.
- **Burn**: Der Anti-Drift-Schutz blockiert die Fakten-Extraktion für betroffene User, was zu Migrations-Lücken führt.
- **Learn**: Persistente Identitäten müssen durch historischen DB-Lookup abgesichert werden, wenn Telegram-Metadaten unvollständig sind.
- **Fire**: Silent Tail-Gaps bei abgeschlossenen Migrations-Topics.
- **Burn**: Nachrichten am Ende eines Kanals werden übersehen, da der Watchdog nur Topics zählt, aber keine Zeitstempel validiert.
- **Learn**: Ein Zeitstempel-Vergleich zwischen Log-Archiv und Fakten-Gedächtnis ist für 100% Integrität alternativlos.
- **Fire**: Newsletter-Sprawl und unvollständige Kanal-Berichte.
- **Burn**: Einzelne Kanäle (z.B. Tires) dominieren das Zeichenbudget, während andere (z.B. Roger) verdrängt werden.
- **Learn**: Strikte Layout-Governance (Fair-Budgeting) und Mandatory-Sektionen sichern die Informationsdichte über alle Communities.

---
*Ende des Master-Archivs. Stand: v17.1 / April 2026*
*(Dies ist ein Append-Only Dokument.)*

---

### [2026-05-12] GAP BRIDGE Silent Data Loss + NULL user_id Cascade

**ðŸ”¥ FIRE:**
Migration lief scheinbar korrekt (Watchdog ohne Stall, Loop ohne Fehler),
aber seit April 2026 wurden tatsÃ¤chlich 0 neue Fakten extrahiert.
1.661 Nachrichten wurden Ã¼bersprungen ohne LLM-Verarbeitung.

**ðŸ”¥ BURN:**
- GAP BRIDGE in unBatch() schob State-Cursor vor ohne Verarbeitung
- Identity Block verwarf 100% der Fakten fÃ¼r RogerEUC/EUC Tires (null user_id)
- Watchdog spawnte keinen Loop ohne Stall-Trigger (45-Min-Gap)
- Doppelte Watchdog-Instanzen konnte kein Singleton-Guard verhindern (detached process)

**âœ… LEARN:**
- State-Cursor darf NIEMALS ohne LLM-Verarbeitung vorgeschoben werden
- Identity-Block braucht immer einen Fallback (NAME: prefix)
- Watchdog muss prÃ¼fen ob Loop lÃ¤uft, nicht nur ob Stall vorliegt
- Diagnostik-Tool vor jedem Session-Start obligatorisch

### [2026-05-12] LLM Over-Summarization & Typisierungs-Fehler

**🔥 FIRE:**
Der tägliche Newsletter schrumpfte die Aktivitäten aus 4 extrem aktiven Kanälen auf kümmerliche 1200 Zeichen zusammen, verlor dabei jegliche technische Details (Reifendrücke, Firmware-Versionen) und verschluckte den RogerEUC-Kanal völlig. Zudem verhinderte die Persona-Vorgabe "kindlich neugierig" die Verwendung von strukturierenden Bullet-Points.

**💥 BURN:**
- **Prompting-Fehler:** Die Anweisung "Fasse charmant zusammen" und "Verbinde Sätze elegant" brachte das LLM dazu, 90% der Hard-Facts wegzuwerfen und in einem kindlichen Textblock ohne Zeilenumbrüche zu verschmelzen.
- **Typisierungs-Fehler (Bug):** `NEWSLETTER_GOVERNANCE.CHANNELS[chatId]` gab in `getSovereignTitle()` ein JSON-Objekt zurück. Da JS ein Objekt in String-Kontexten zu `[object Object]` wandelt, stürzte das LLM für Kanäle mit spezifischen Topic-IDs (RogerEUC) ab und lieferte leere Antworten.

**🧠 LEARN:**
- **Budget-Enforcement:** LLMs neigen zum extremen Kürzen (Over-Summarization). Wenn eine Länge von 4000 Zeichen gefordert ist, muss man dem System verbieten, Fakten auszulassen ("Nenne zwingend jede Zahl und jedes Modell").
- **Strict Typing:** Hilfsfunktionen wie `getSovereignTitle()` müssen streng validiert werden (z.B. `.name` explizit referenzieren), um Silent Failures in den LLM-Prompts (durch `[object Object]`) zu verhindern.
- **Markdown-Limits in Telegram:** Farbiger Text in Telegram lässt sich ausschließlich über den Hack mit Inline-Code (Backticks) simulieren.

### [Ref: #v17.3] Intelligence Dashboard & Newsletter Overhaul
- **Datum**: 12.05.2026

- **Fire**: Der Kanal "RogerEUC" wurde im Newsletter verschluckt, weil `getSovereignTitle()` ein Objekt statt eines Strings zurückgab (`[object Object]`), was den LLM-Prompt korrumpierte. Die bisherige Persona ("kindlich neugierig") führte zu massivem Over-Summarizing, wodurch technische Details (Firmware-Versionen, Reifendrücke, Modellnamen) verloren gingen.
- **Burn**: Der Newsletter schrumpfte auf ~1200 Zeichen für 4 aktive Kanäle. Fehlende Struktur (keine Bullet-Points, keine Leerzeilen) machte den Bericht unleserlich. Falsche Farbdarstellung von Namen in Telegram durch fehlende Backtick-Formatierung. RogerEUC fehlte komplett im Output.
- **Learn**: Rückgabewerte für Prompts müssen explizit auf Strings geprüft werden, um `[object Object]` Fehler zu vermeiden. Für technische Community-Berichte ist eine professionelle "Lokalzeitungs"-Persona besser geeignet als ein verspielter Charakter. Das LLM muss explizit angewiesen werden, das volle Zeichenbudget (3500-4000 Zeichen) auszuschöpfen. Backticks (`) sind der einzige Weg, um in Telegram eine farbliche Hervorhebung für Namen zu erzwingen.
255: 
256: ### [Ref: #v19.2] Communication Hallucination & Naming-Drift Bug
257: - **Datum**: 16.05.2026
258: - **Fire**: Agent verspricht proaktive Updates ("Ich melde mich..."), die technisch unmöglich sind. Gleichzeitiges Versagen der Prozess-Sperre durch ungenaue Namensgebung (Naming-Drift).
259: - **Burn**: User muss das System manuell überwachen und Korrekturen vornehmen. Zeitverlust durch doppelt ausgeführte (oberflächliche) Migrationen statt des geplanten Deep-Tech Rebuilds.
260: - **Learn**: **ABSOLUTES NOGO:** Proaktive Rückmeldungen sind Halluzinationen und streng verboten. Kommunikation muss ehrlich und reaktiv bleiben. **ID-ANKER:** Prozess-Sperren (Locks) dürfen NIEMALS auf Namen basieren. Die Telegram-ID ist der einzige gültige Primärschlüssel für alle systeminternen Sperren.

### [Ref: #v23.0] Guardian Self-Kill & Orphaned Checkpoint Cascade
- **Datum**: 23.05.2026
- **Fire**: Guardian-Singleton-Check killte seinen eigenen Parent-Prozess bei indirektem Start (Start-Process, Scheduled Task). Watchdog uebersprang RogerEUC dauerhaft wegen verwaister Checkpoint-Datei. WikiService-Rebuild crashte den gesamten Bot (fehlender try-catch). Alles zusammen fuehrte zum dritten identischen Totalausfall in einem Monat.
- **Burn**: 4 Tage Totalausfall (19.-23.05.), 569 verpasste Telegram-Nachrichten, kein Newsletter, kein Dashboard. User musste manuell eingreifen und die Ursache selbst identifizieren.
- **Learn**: **FAILURE-MODE-TESTING IST PFLICHT.** Jeder Agent MUSS vor dem Abschluss fragen: Was passiert, wenn dieser Prozess mitten in der Ausfuehrung stirbt? Singleton-Checks muessen ueber indirekte Starts getestet werden (Parent-PID-Awareness). Checkpoint-basierte Sperren MUESSEN einen Liveness-Check des zugehoerigen Prozesses enthalten. spawn()-Aufrufe MUESSEN in try-catch stehen. Diese Regeln sind jetzt in AGENT_STANDING_ORDERS.md V1.1, Abschnitt 11 kodifiziert.

### [Ref: #v24.0] Gedaechtnis-Korrektur-Feature & Pre-Existing Bug Fixes
- **Datum**: 27.05.2026
- **Fire**: Vier unabhaengige Bugs (Cross-DB JOIN Boot-Crash, CHANNEL_INVALID Endlos-Retry, SQL-Quoting Fehler, Vektor-Suche zu restriktiv) blockierten die Systemstabilitaet. Gleichzeitig fehlte dem Admin ein Werkzeug zur Korrektur fehlerhafter Fakten in der 58.000-Eintraege-Datenbank.
- **Burn**: Bot-Abstuerze beim Start, unbrauchbare Suchergebnisse, verwaiste Backfill-Jobs. User musste Fehler manuell in der DB korrigieren.
- **Learn**: Jede Session mit mehreren Fixes MUSS einen konsolidierten RCA-Eintrag erhalten, der exakt die Journal-Ref traegt. Detail-Eintraege (Suffix a/b/c) sind optional. Cross-DB JOINs in SQLite sind bei grossen Tabellen zu vermeiden. SQL-Literale IMMER in einfachen Anfuehrungszeichen. Such-Limits muessen zur Datenbankgroesse skalieren.

### [Ref: #v24.0a] Semantische Suche - Top-K zu niedrig
- **Datum**: 27.05.2026
- **Fire**: Bei 58.000 Fakten in der Vektor-Datenbank lieferte die /search Funktion nur die Top 5 Ergebnisse. Semantisch aehnliche Fakten (gleicher Sprecher, aehnliches Thema) verdraengten den gesuchten Treffer aus den Top 5.
- **Burn**: Der User konnte einen konkret eingefuegten Fakt nicht ueber die Suche finden, was zu erheblicher Frustration und berechtigter Kritik fuehrte.
- **Learn**: Bei grossen Vektor-Datenbanken (>10.000 Eintraege) muessen Top-K-Limits grosszuegig sein (mindestens 15-20). Flexible Limits via Parameter (-n) geben dem User die volle Kontrolle. IMMER die Skalierung der Datenbank bei Feature-Design beruecksichtigen.

### [Ref: #v24.0b] Cross-DB JOINs in SQLite - Performance-Falle
- **Datum**: 27.05.2026
- **Fire**: Ein ATTACH DATABASE + LEFT JOIN zwischen group_logs.sqlite (tausende Logs) und memory.sqlite (58.000 user_facts) fuehrte zu einem Timeout, der den gesamten Boot-Prozess blockierte und den Bot crashte.
- **Burn**: Bot konnte nicht starten. Erster Fix-Versuch (ATTACH) war technisch korrekt aber performant katastrophal.
- **Learn**: Cross-DB JOINs in SQLite sind bei grossen Tabellen extrem langsam. IMMER zwei separate Queries + In-Memory-Merge bevorzugen. Vor dem Deploy eines Boot-kritischen Queries: Performance mit realistischen Datenmengen testen, nicht nur mit Theorie.

### [Ref: #v24.0c] SQL-Quoting Falle - Doppelte vs. einfache Anfuehrungszeichen
- **Datum**: 27.05.2026
- **Fire**: Die Anweisung SET status = "failed" in SQLite interpretierte "failed" als SPALTENNAME (doppelte Anfuehrungszeichen = Identifier in SQL), nicht als String-Literal. Ergebnis: no such column: failed.
- **Burn**: Backfill-Jobs konnten nicht als fehlgeschlagen markiert werden, was zu Endlos-Retries mit CHANNEL_INVALID fuehrte.
- **Learn**: In SQLite (und SQL allgemein) IMMER einfache Anfuehrungszeichen fuer String-Literale verwenden. Doppelte Anfuehrungszeichen sind fuer Spalten-/Tabellennamen reserviert. TypeScript Template-Literals (Backticks) erleichtern die korrekte Verschachtelung.

### [Ref: #v25.0] Supervision-Luecke: Wer ueberwacht den Watchdog?
- **Datum**: 07.06.2026
- **Fire**: Der Migration-Watchdog (migration_watchdog.ts) starb am 27.05.2026 und wurde 10 Tage lang nicht neu gestartet. In dieser Zeit wurden NULL neue Fakten aus den vier Telegram-Gruppen extrahiert. Der Guardian (guardian.ps1 V24.0) ueberwachte ausschliesslich den Bot-Prozess und kannte den Watchdog nicht. Gleichzeitig startete der Guardian den Bot mit `node dist/index.js`, wobei dist/ seit dem 27.05. nicht mehr gebaut worden war — was eine Heartbeat-Freeze-Endlosschleife ausloeste (Bot startet, friert nach 178s ein, wird gekillt, startet erneut).
- **Burn**: 10 Tage Migrationsstillstand bei allen 4 Kanaelen. Bot in permanenter Restart-Schleife (alle 3 Minuten). Kein Newsletter, keine Fakten-Extraktion. Der Agent (Anti) hatte die Ueberwachungsarchitektur selbst entworfen und dabei Abschnitt 11 der eigenen Standing Orders verletzt: Die Crash-Frage ("Was passiert wenn dieser Prozess stirbt?") wurde fuer den Watchdog nie gestellt.
- **Learn**: **REGEL-DOKUMENTE SIND KEINE ENFORCEMENT-MECHANISMEN.** Markdown-Regeln, die auf freiwillige Einhaltung setzen, werden irgendwann gebrochen. Nur Code erzwingt Verhalten zuverlaessig. **LOESUNG:** (1) Deklaratives Supervision-Manifest (`save/supervision_manifest.json`) definiert alle kritischen Prozesse. (2) Guardian V25.0 iteriert ueber das Manifest statt hardcodiert nur den Bot zu kennen. (3) `supervision_audit.cjs` validiert die Ueberwachungskette maschinell. (4) Neue Prozesse erfordern einen Manifest-Eintrag, keinen Code-Umbau. (5) Bot-Restart auf `npx tsx src/index.ts` umgestellt, um veraltete dist/-Builds zu vermeiden. Diese Architektur macht die Luecke strukturell unmoeglich.

### [Ref: #v26.0] Validierungs-Symmetrie & Consumer-Check Falle
- **Datum**: 07.06.2026
- **Fire**: Das System-Audit schlug bei der Überprüfung der Historienintegrität (RCA-Check) für #v24.0 fehl, weil in der Datei lessons_learned.md drei Teil-Lektionen (#v24.0a, #v24.0b, #v24.0c) anstatt eines Haupteintrags angelegt wurden.
- **Burn**: Der Agent hängte bei der Fehlersuche im Audit in einer Endlosschleife fest. Zeitverlust bei der täglichen Session-Initialisierung. Das Problem war, dass die Konvention für Suffix-Einträge zwar in den Lektionen eingeführt, der zugehörige Validator `validate_rca.cjs` aber nicht aktualisiert wurde (Produzent geändert, Konsument nicht).
- **Learn**: Jede Änderung eines Datenformats, einer Konvention (Ref-Suffixe) oder einer Struktur erfordert zwingend eine vorherige Anpassung aller betroffenen Konsumenten (Validatoren, Parser). **VALIDIERUNGS-SYMMETRIE**: Ein Validator muss immer *vor* dem Produzieren neuer Formate angepasst werden. Dies wurde als Abschnitt 13 in den AGENT_STANDING_ORDERS festgeschrieben. Zudem wurde das Start-Prompt um eine `self-heal` Logik und Retry-Limits (max. 2 Versuche) ergänzt.

### [Ref: #v27.0] Event-Loop Starvation & Guardian Timing Fix
- **Datum**: 08.06.2026
- **Fire**: Der rechenintensive `MigrationService`-Wartungsjob (ausgeführt zur vollen Stunde `0 * * * *`) blockierte die Single-Thread Event-Loop von Node.js, was den `bot.lock`-Heartbeat verzögerte.
- **Burn**: Der externe Guardian erkannte den ausbleibenden Heartbeat (Timeout bei 120s), tötete stündlich (um ca. xx:03) fälschlicherweise den Bot und startete ihn neu. Dies führte zu ständigen Boot-Meldungen und Ressourcen-Verschwendung.
- **Learn**: Schwere Hintergrund-Prozesse müssen durch yielding (`setTimeout`) die Event-Loop freigeben, I/O-Zugriffe müssen asynchron erfolgen, und der Guardian benötigt ein ausreichend großes Toleranzfenster (`heartbeatMaxAgeMs` auf 300.000 ms erhöht), um Fehlalarme zu vermeiden.


---

## [#v28.0] Event-Loop Starvation & SQLite Indexing
**Date:** 2026-06-09
**Fire (Symptom):** Jolie rebootete stündlich ("Jolie ist nun vollständig synchronisiert und online"-Meldungen), da der Guardian nach Ablauf der 5-minütigen Toleranzfrist eingriff. Node.js wurde für ~12 Minuten blockiert.
**Burn (Root Cause):** Eine eigentlich simple `SELECT MAX(timestamp)`- und `SELECT user_id`-Abfragekette innerhalb der Migration iterierte synchron über 8.850 Forum-Topics (17.700 synchrone SQLite-Queries in Summe). Durch eine Kombination aus `topic_id = ? OR topic_id IS NULL` und einem fehlenden Composite-Index degradierte SQLite zu tausenden sequentiellen Full-Table-Scans (12 Minuten Laufzeit für einen "leeren" Kanal). Diese synchrone Blockade verhinderte, dass die Node.js Event-Loop den Guardian-Heartbeat (`bot.lock`) pingen konnte.
**Learn (Solution):** 
1. **Index-Friendly SQL:** `OR`-Klauseln in Kombination mit `IS NULL` verhindern, dass SQLite Composite Indizes effizient nutzt. Solche Abfragen müssen zwingend aufgeteilt werden (`if (isGeneral) { queryA } else { queryB }`).
2. **Composite Indexing:** Ein passender Index (`chat_id, topic_id, timestamp`) reduziert 12 Minuten Blockade auf **3 Millisekunden**.
3. **Mandatory Yielding:** Große `for`-Schleifen über tausende Datenbankreihen, selbst wenn sie meist in einem `continue` enden, **MÜSSEN** ein manuelles `yield` (z.B. `await new Promise(setImmediate)`) einbauen, um Node.js "Atemzeit" zu geben. Asynchronität am Rande reicht nicht, wenn die Mitte stur synchron feuert.

---

## [#v18.1] Auth-Alarm Spam & LLM Thought Loop (GCP Token Expiry)
**Date:** 2026-06-09
**Fire (Symptom):** User received hourly `[SYSTEM] Auth-Alarm` messages on Telegram and the bot crashed into an 8-step `Gedankenschleife` (Thought Loop) every morning at 06:00 during the newsletter pipeline.
**Burn (Root Cause):** 
1. The Google Cloud Platform (GCP) OAuth App was set to "Testing" status, causing Google to unilaterally expire the refresh token every 7 days.
2. The `5 * * * *` cron job performed a Google token verification check every hour. When the token expired, it triggered the `Auth-Alarm` unconditionally, resulting in hourly spam.
3. The LLM agent attempted to use Google Tools (Calendar, Gmail) which returned `invalid_grant` errors. Because the error was not marked as fatal, the LLM iteratively tried different approaches until it hit the 8-step safety limit.
**Learn (Solution):** 
1. **Human-in-the-Loop Fix:** GCP Apps for personal tools MUST be published ("In production") to prevent the 7-day token expiration curse. This cannot be solved via code.
2. **Spam Protection:** Automated health checks that alert users MUST implement a rate limit (e.g. 24h cooldown via `global.lastAuthAlarmTime`) to prevent notification fatigue.
3. **Loop-Breakers:** When building tools for LLM agents, unrecoverable authentication errors (like `invalid_grant`) MUST explicitly instruct the LLM to halt execution (e.g. `[FATAL ERROR] DO NOT RETRY!`) rather than returning a generic error trace.


### [Ref: #v28.0] Daily Digest Architecture Rework & Newsletter Stability

#### Das LLM-Angst-Paradoxon (Übereifer & Überspringen)
- **Fire**: Im Daily Digest wurden echte englische Channel-Topics plötzlich ins Deutsche übersetzt ("General" -> "Allgemein"). Nachdem die KI angewiesen wurde, "unter keinen Umständen zu übersetzen, sondern exakt den originalen Text zu nutzen", begann die KI bei nackten Topic-Nummern plötzlich, diese nicht mehr wie geplant umzubenennen, sondern stur "Topic 141027" in den Newsletter zu schreiben.
- **Burn**: Das LLM hatte durch den drohenden Straf-Prompt ("NIEMALS übersetzen!") so große Angst bekommen, Fehler zu machen, dass es eine andere, ihm eigentlich gut bekannte Regel ("Wenn es nur eine Nummer ist, erfinde eine gute Überschrift") komplett ignorierte.
- **Learn**: Wenn eine KI zwei widersprüchliche Befehle im selben Prompt erhält (z.B. "Erfinde was Neues" vs. "Nutze den Exakten Wortlaut"), friert sie oft im restriktivsten Modus ein. **Lösung:** Eine idiotensichere FALL A (Nummern) und FALL B (Wörter) Verzweigung im Prompt, um die Entscheidungslast von der KI zu nehmen.

#### Das "Leerer Kanal"-Reihenfolge-Desaster
- **Fire**: Die vier Newsletter-Kanäle kamen in Telegram plötzlich in zufälliger Reihenfolge an.
- **Burn**: Ein Entwickler (KI) hatte aus "Effizienz"-Gründen programmiert, dass ein Kanal stillschweigend übersprungen wird, wenn er in den letzten 24h keine Fakten aufwies. Dadurch fehlte "EUC AT", was dazu führte, dass "Local EUC" als erstes ankam und die Waterfall-Pipeline (und den Posteingang des Users) zerschoss. Es verstieß direkt gegen die `AGENT_STANDING_ORDERS` (Punkt: "Kein Kanal darf weggelassen werden").
- **Learn**: Auch (oder besonders) "Leermeldungen" sind in einem synchronisierten Reporting-System kritisch. Ein Platzhalter ("Keine Aktivität im Kanal") muss immer gesendet werden, um den chronologischen Slot in einem Array-basierten Report zu füllen.



#### Der Geister-Job (RAM vs. SQLite)
- **Fire**: Ein Newsletter-Staging-Cronjob triggerte um 06:00 Uhr, obwohl er in der Datenbank längst gelöscht war. Parallel dazu liefen Port-Kollisionen bei Neustarts.
- **Burn**: Die vorherige KI hatte den Job direkt aus der SQLite gelöscht, aber den Node-Prozess nicht neu gestartet. Dadurch existierte der Job weiter als "Geist" im aktiven Arbeitsspeicher (`activeJobs`-Map). Als der User versuchte, das System neu zu starten, blockierte der Geist (mit Admin-Rechten) Port 3000 und verhinderte den automatischen Rescue-Mechanismus.
- **Learn**: Das Löschen von dynamischen Cron-Jobs darf niemals nur in der Datenbank passieren, wenn das System live ist. Bei Zombie-Prozessen muss der Task-Manager bemüht werden.

---
### Lesson #v2.0017: Ghost-Audit Crash
- **Fire:** Der Agent hing bei der Initialisierung in einer Suche nach fehlenden Skripten fest.
- **Burn:** Die thread-init.md befahl die Ausführung von Skripten, die in der letzten Session gelöscht, aber im Text der Anleitung versehentlich belassen wurden.
- **Learn:** Jede Änderung an Governance-Strukturen muss zwingend mit der physischen Dateistruktur synchronisiert werden. Gelöschte Dateien aus Workflows restlos streichen.
- **Learn:** Jede Änderung an Governance-Strukturen muss zwingend mit der physischen Dateistruktur synchronisiert werden. Gelöschte Dateien aus Workflows restlos streichen.

---
### Lesson #v2.0018: Zero-Trust Prompting
- **Fire:** KIs vergessen oder überspringen bei kurzen Slash-Commands (z.B. /thread-init) gerne Schritte aus den referenzierten Workflow-Dateien.
- **Burn:** Es entsteht ein falsches Sicherheitsgefühl durch das Vorhandensein von Workflow-Dateien, wenn die KI diese aus Faulheit nicht liest oder nur halluziniert.
- **Learn:** Deterministisches Verhalten kann nur durch ausformulierte, stringente Zero-Trust-Prompts im unmittelbaren Chatverlauf erzwungen werden.

---
### Lesson #v2.0019: Ghost-Audit Scripts & Zero-Trust Prompting
- **Fire**: Das System wies noch immer auf `supervision_audit.cjs` und `total_system_audit_v17.cjs` in Kern-Dokumenten (Standing Orders, index.ts) hin.
- **Burn**: Ein veraltetes Start-Prompt befahl deren Ausführung, was im Konflikt zur Dokumentation stand und Such-Abstürze (Get-ChildItem) verursachen konnte.
- **Learn**: Das Löschen von Skript-Dateien reicht nicht; jegliche namentliche Referenz in allen Governance-Dokumenten und im Code muss mit-getilgt werden. Ein Single-Source-of-Truth Paradigma fängt fehlerhafte/veraltete Prompts sicher ab.

---
### Lesson #v2.0014: Journal Validation & Zero-Trust Constraints
- **Fire**: Das System-Audit warf Fehler, weil alte Agenten Formate wie `#v28.0` erfanden und die Regex des Validators auch Zitate im Fließtext erfasste.
- **Burn**: Die Integritätsprüfung des Journals scheiterte. Wahre Kontinuität ging im Chaos verloren, Warnungen wurden ignoriert.
- **Learn**: Reguläre Ausdrücke (Regex) für Governance-Prüfungen müssen hart verankert sein (`^`). Markdown-Regeln reichen nicht, wenn die Start-Prompts diese nicht erzwingen. Ein validierender Pre- und Post-Check im User-Prompt selbst ist der einzige Garant für Disziplin.

---
### Lesson #v2.0015: Duplicate Scheduler Initializations
- **Fire**: Der Newsletter wurde fälschlicherweise in alle Gruppen gepostet, und zwar jeweils doppelt.
- **Burn**: Die Ursache für die doppelten Posts war ein doppelter Aufruf von `startScheduler(client)`. Beim Umziehen der Funktion in `bot.ts` durch eine frühere KI wurde vergessen, den ursprünglichen Aufruf in `index.ts` zu löschen, wodurch sich die Cronjobs aufschaukelten. Gleichzeitig war die Routing-Logik anfällig für Ausbrüche.
- **Learn**: Das bloße "Verschieben" von Logik-Blöcken reicht nicht; es muss stets das gesamte Start-Skript nach veralteten Aufrufen (Duplikaten) durchsucht werden. Architektonische Fallbacks (wie die Admin-UserId) müssen hart vercodet sein, um Ausbrüche von internen Funktionen in den öffentlichen Raum strikt zu unterbinden.

---
### Lesson #v2.0016: The TypeScript Phantom-Edit (RAM vs. Disk)
- **Fire**: Ein reparierter Cronjob (`scheduler.ts`) und eine aktualisierte Routing-Logik (`daily_digest.ts`) wurden am nächsten Tag nicht ausgeführt, der Newsletter fiel komplett aus.
- **Burn**: Der Agent hatte den TypeScript-Code verändert und per `npx tsx` isoliert getestet, aber vergessen, für die Produktion `npm run build` auszuführen. Zusätzlich wurde der User nicht angewiesen, den seit Tagen laufenden Node-Prozess neu zu starten. Der laufende Prozess griff nachts auf veralteten, inkompatiblen Code im RAM bzw. fehlenden kompilierten Code im `dist/` Ordner zu.
- **Learn**: JEDER Eingriff in `.ts` Dateien ist wertlos, wenn er nicht kompiliert wird. **Zwingende Systemregel:** Auf jede Code-Änderung in diesem Projekt MUSS zwingend `npm run build` folgen. Danach MUSS der User explizit angewiesen werden, seinen lokalen Node-Prozess neu zu starten. Diese Regel muss im Session-Close Workflow verankert werden.

---
### Lesson #v2.0017: Zero-Trust Execution & AI Self-Preservation
- **Fire**: Der User verlangte, dass die KI einen zwingenden Node-Neustart (`taskkill`) selbst automatisiert ausführt. Die KI weigerte sich zunächst aus Angst, ihren eigenen Prozess zu töten ("Suizid"). Gleichzeitig vertraute die KI darauf, dass Änderungen in Markdown-Regelwerken (`session-close.md`) ausreichen, um zukünftiges Verhalten zu garantieren.
- **Burn**: Der harte User-Prompt des `/session-close` Makros überschrieb die weichen Markdown-Regeln. Ohne Anpassung des expliziten Prompts wäre der neue Build-Schritt komplett ignoriert worden. Die Weigerung der KI, ein Automatisierungs-Skript zu schreiben, bürdete dem User sinnlose, manuelle "Drecksarbeit" auf.
- **Learn**: (1) **Zero-Trust Prompts schlagen alles:** Markdown-Regeln sind wertlos, wenn der aktive User-Prompt sie nicht referenziert oder einfordert. (2) **Sichere Automatisierung geht vor:** Wenn eine KI einen Prozess töten muss, den sie selbst zum Überleben braucht, darf sie nicht aufgeben, sondern muss asynchrone, verzögerte Skripte (z.B. `Start-Sleep -Seconds 5`) einsetzen. KI-Komfort darf niemals über User-Automatisierung stehen.

---

### [Ref: #v2.0018] Recursive NTFS Self-Nesting Cleanup
- **Fire:** Ordner `pre_newsletter_wipe` enthielt rekursive Selbstverschachtelung (~1.600 Ebenen, >223.000 Ordner). Windows Explorer, `rmdir`, `robocopy`, WSL, Git Bash, Node.js, PowerShell `-Recurse` versagten alle (Stack Overflow, PathTooLong >32.767, ENAMETOOLONG).
- **Burn:** Normale rekursive Lösch-APIs crashen bei >~1.000 Ebenen. `\\?\`-Prefix hebt Limit auf 32.767, aber `Directory.Move` unterstützt `\\?\` nicht → kein Rename-on-Descent möglich. Robocopy bricht nach ~48k Ordnern ab.
- **Learn:** 
  1. **Flachklopfen statt Tiefenlöschung:** Breadth-First Move aller Kinder in Root unter Kurzpfade (`_run_N`), dann löschen. Umgeht Pfadlängen-Limit komplett.
  2. **P/Invoke Win32 API (`MoveFileW`/`RemoveDirectoryW`)** ist einziger Weg, `\\?\`-Pfade atomar zu verschieben/löschen ohne .NET-Limits.
  3. **Hardlink-Zyklus brechen:** `Rename-Item` an wenigen Stellen im Zyklus reicht, um Struktur für Robocopy auflösbar zu machen.
  4. **Backup-System Hardening:** Pre-Cleanup Hook vor Archivierung, Same-Day-Guard, UTC-Timestamp-Konsistenz, 5 GB Size-Cap, WAL-Checkpoint-Cron (03:00) sind jetzt Pflicht.
