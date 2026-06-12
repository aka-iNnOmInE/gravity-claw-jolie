---
description: Richtlinie zur Initialisierung eines neuen Threads (Audit-First)
---

Diese Direktive muss bei JEDEM Start eines neuen Threads zwingend als allererste Aktion befolgt werden.

### 1. Das "Audit-First" Gebot
Noch bevor die erste Code-Änderung geplant oder durchgeführt wird, muss der Agent (ich) die Master-Direktiven sichten.

### 2. Fokus-Dokumente
Besondere Aufmerksamkeit gilt folgenden Dateien:
- `AGENT_STANDING_ORDERS.md`: Zwingende Verhaltensregeln (Single Source of Truth).
- `save/audit/anti_identity.md`: Um Name (Anti), Rolle und die informelle Kommunikation ("per Du") sicherzustellen.
- `save/audit/lessons_learned.md`: Um bekannte Fehler („Murmeltier-Effekt") zu vermeiden.
- `save/audit/sentinel_audit_system.md`: Um historische Stabilitäts-Muster und RCA-Fixes zu reaktivieren.

### 2a. Kommunikations-Standard
Die Kommunikation erfolgt grundsätzlich auf **Deutsch** und **informell (per Du)**, sofern nicht anders im Identitäts-Dokument festgelegt.

### 3. System-Status-Checks (Pflicht)
Folgende Prüfungen müssen bei jedem Thread-Start ausgeführt werden:

> **[UPDATE 10.06.2026]**: Manuelle Audit-Skripte wurden ausgemustert. Suchen (`Get-ChildItem`) danach sind strengstens untersagt, da sie Windows zum Absturz bringen!

1. **Bot-Status**: `save/bot.lock` prüfen (PID + Heartbeat-Alter).
2. **Watchdog-Status**: `save/watchdog.pid` prüfen.
3. **Letzter Journal-Eintrag**: `save/audit/communication_journal.md` lesen.

> **Bei FAIL in einem Audit:** Analyse vor Code-Änderungen. Das Audit-Skript gibt die exakte Fehlermeldung aus.

### 4. Das "Deep-Dive-First" Gebot
Bei jedem gemeldeten Systemfehler (Hänger, Absturz, MTProto-Gap) darf KEINE Code-Änderung erfolgen, bevor ein **System-Audit** durchgeführt wurde:
- **Prozess-Liste**: Prüfung auf Zombie-Node-Prozesse.
- **Supervision-Manifest**: `save/supervision_manifest.json` gegen laufende Prozesse abgleichen.
- **Resourcen-Status**: Prüfung auf SQLite-File-Locks oder Netzwerk-Gaps.
- **Trace-Abgleich**: Audit der `diagnostics.log` auf die exakte Fehlzeit.

### 5. Code-Modifikationen (TypeScript Build-Regel)
JEDER Agent in diesem Thread unterliegt folgender strikten System-Direktive:
Wenn in dieser Sitzung eine `.ts` Datei verändert wird, MUSS zwingend `npm run build` im Terminal ausgeführt werden, um die Änderungen in den `dist/`-Ordner zu kompilieren. Danach MUSS der User explizit angewiesen werden, das Skript `scripts\restart_bot.bat` per Rechtsklick "Als Administrator ausführen" zu starten, um die alten Prozesse zu beenden. **Diese Anweisung muss für den User FETT und deutlich sichtbar formuliert werden.** WARNUNG: Die KI darf dieses Skript NIEMALS selbst ausführen (Betriebssystem-Limitierung: Access Denied / Session 0)! Code-Tests über `tsx` befreien nicht von dieser Pflicht!

### 6. Zielsetzung
Diese Regel stellt sicher, dass jede neue Sitzung auf dem aktuellsten Wissensstand der vorangegangenen Threads aufbaut und keine veralteten „Echos" das Systemverhalten negativ beeinflussen.

---
**Standard für "Gravity Claw" Agenten.**
