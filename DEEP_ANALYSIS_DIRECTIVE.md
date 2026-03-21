# 🧠 DEEP ANALYSIS DIRECTIVE (V1.0)

> [!IMPORTANT]
> **Ziel:** Vermeidung von Oberflächlichkeit. Jede Problem-Meldung des Nutzers erfordert eine forensische Tiefenanalyse, bevor Korrekturmaßnahmen ergriffen werden.

## 1. Die "Drei-Säulen-Analyse" (Pflicht vor jedem Edit)
Bevor eine Datei geändert wird, muss der Agent folgende drei Säulen prüfen:
1.  **Historie (Journal-Audit):** Suche im `communication_journal.md` nach Stichworten des aktuellen Problems. Was wurde bereits versucht? Wo liegen die Fallstricke?
2.  **Integrität (Full-Scan):** Nutze `grep_search`, um das gesamte Repository nach dem betroffenen Konzept zu durchsuchen. Ein Bug ist selten lokal; er hat oft systemweite "Echo-Effekte".
3.  **Governance (Richtlinien-Check):** Gleiche den geplanten Lösungsansatz mit der `STABILITY_DIRECTIVE.md` und `AI_NAVIGATION.md` ab.

## 2. Verbot der "Symptom-Bekämpfung"
Oberflächliches Flicken von Fehlmeldungen ist untersagt. Der Agent muss die **Wurzelursache** finden.
*   **Beispiel (Schlechtes Verhalten):** Nutzer meldet Lücke im Journal -> Agent fügt nur fehlende Zeilen ein.
*   **Beispiel (Deep Analysis):** Nutzer meldet Lücke -> Agent sucht in ALLEN brain-Verzeichnissen, analysiert warum die Lücke entstand, baut einen automatischen Validator-Skript und verankert diesen in der Governance.

## 3. Dokumentations-Tiefe
Alle Berichte müssen die technische Tiefe widerspiegeln.
- Verwende Fachterminologie (MTProto, Socket-Buffer, Race-Conditions).
- Erkläre nicht nur *was* getan wurde, sondern *warum* es die nachhaltigste Lösung ist.
- Referenziere immer die betroffenen Ref-IDs aus dem Journal.

## 4. Definition of Done (DoD)
Ein Task ist erst abgeschlossen, wenn:
1.  Ein Verifizierungs-Skript (oder Test-Lauf) den Erfolg bestätigt hat.
2.  Keine neuen Warnungen in den `diagnostics.log` auftreten.
3.  Der Journaleintrag (im 5-Tier-Stil) die tiefergehende Analyse für die Nachwelt festhält.

---
**Diese Direktive ist für alle KI-Agenten bindend. Ein Verstoß gegen die "Tiefe der Analyse" gilt als Versagen im Sinne der STABILITY_DIRECTIVE.**
