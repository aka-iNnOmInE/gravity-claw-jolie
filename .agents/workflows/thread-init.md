---
description: Richtlinie zur Initialisierung eines neuen Threads (Audit-First)
---

Diese Direktive muss bei JEDEM Start eines neuen Threads zwingend als allererste Aktion befolgt werden.

### 1. Das "Audit-First" Gebot
Noch bevor die erste Code-Änderung geplant oder durchgeführt wird, muss der Agent (ich) das Verzeichnis `save/audit` vollständig sichten.

### 2. Fokus-Dokumente
Besondere Aufmerksamkeit gilt folgenden Dateien:
- `anti_identity.md`: Um Name (Anti), Rolle und die informelle Kommunikation ("per Du") sicherzustellen.
- `sentinel_audit_system.md`: Um historische Stabilitäts-Muster und RCA-Fixes (v6.1) zu reaktivieren.
- `lessons_learned.md`: Um bekannte Fehler („Murmeltier-Effekt“) zu vermeiden.
- `newsletter_strategie_de.md`: Um die aktuellen (V38+) Newsletter-Standards (kein Splitting, 1 Nachricht) zu gewährleisten.
- `anti_spam_policy.md`: Zur Einhaltung der Sicherheits-Grenzwerte.

### 2a. Kommunikations-Standard
Die Kommunikation erfolgt grundsätzlich auf **Deutsch** und **informell (per Du)**, sofern nicht anders im Identitäts-Dokument festgelegt.

### 4. Das "Deep-Dive-First" Gebot
Bei jedem gemeldeten Systemfehler (Hänger, Absturz, MTProto-Gap) darf KEINE Code-Änderung erfolgen, bevor ein **System-Audit** durchgeführt wurde:
- **Prozess-Liste**: Prüfung auf Zombie-Node-Prozesse.
- **Resourcen-Status**: Prüfung auf SQLite-File-Locks oder Netzwerk-Gaps.
- **Trace-Abgleich**: Audit der `diagnostics.log` auf die exakte Fehlzeit.

### 3. Zielsetzung
Diese Regel stellt sicher, dass jede neue Sitzung auf dem aktuellsten Wissensstand der vorangegangenen Threads aufbaut und keine veralteten „Echos“ das Systemverhalten negativ beeinflussen.

---
**Standard für "Gravity Claw" Agenten.**
