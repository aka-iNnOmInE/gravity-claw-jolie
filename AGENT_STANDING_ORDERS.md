# AGENT STANDING ORDERS (V1.0)
## Single Source of Truth für alle KI-Agenten im Gravity Claw Projekt
*Konsolidiert am 18.04.2026 durch Claude Sonnet 4.6 (Thinking)*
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
