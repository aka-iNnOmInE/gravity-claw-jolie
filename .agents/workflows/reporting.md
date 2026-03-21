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

---
**Standard für "Gravity Claw" Agenten.**
