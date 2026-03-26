---
description: Richtlinie für das finale Reporting und Journaling
---

Diese Direktive muss bei jedem Abschluss einer Aufgabe (Finale Berichterstattung) zwingend befolgt werden.

### 1. Sprache
Sämtliche Kommunikation im finalen Report (via `notify_user`) muss in **Deutsch** erfolgen.

### 2. Inhalt des Reports
Jeder finale Report muss folgende Elemente enthalten:
- **Einleitung (Reformuliertes Anliegen)**: Das ursprüngliche Anliegen des Users, sinngemäß richtig, aber in professionellem und korrektem Deutsch formuliert.
- **Zusammenfassung**: Eine prägnante Liste der durchgeführten Aktionen und gelösten Probleme.
- **Journal-Referenz**: Die ID des entsprechenden Eintrags im Projekttagebuch (z.B. `[Ref: #v2.0034]`).

### 3. Journaling-Prozess
Bevor der finale Report gesendet wird, muss die Datei `save/audit/communication_journal.md` gemäß der Vorlage `.agents/templates/journal_entry.md` aktualisiert werden. Dabei ist zwingend eine der folgenden Kategorien zu wählen:

#### 📊 Kategorie-Legende:
- 🛠️ **BUG-FIX** (`> [!CAUTION]`) - Richtigstellung von Fehlern.
- ✨ **FEATURE** (`> [!IMPORTANT]`) - Neue Fähigkeiten oder Tools.
- ⚙️ **OPTIMIERUNG** (`> [!TIP]`) - Code-Pflege & Refactoring.
- 🛡️ **GOVERNANCE** (`> [!WARNING]`) - Architektur-Regeln & Standards.
- 💬 **STRATEGIE** (`> [!NOTE]`) - Planung & strategischer Dialog.
- 🔄 **STRATEGIE-SYNC (ANTI-ECHO)** (`> [!TIP]`) - **Zwingende Synchronisation** von Code-Änderungen mit Architektur-Vorgaben in `save/audit/`.

### 4. Die "Anti-Echo-Pflicht" (V42)
Bevor eine Sitzung mit `/session-close` beendet oder ein neuer Thread eröffnet wird, muss der Agent (ich) prüfen, ob die aktuellen Code-Anpassungen die im Verzeichnis `save/audit` liegenden Strategie-Dokumente (z.B. `newsletter_strategie_de.md`, `anti_spam_policy.md`) beeinflussen. Betroffene Dokumente sind zwingend zu aktualisieren. Dies verhindert den „Groundhog-Effekt“ (veraltete Anweisungen).

---
**Standard für "Gravity Claw" Agenten.**
