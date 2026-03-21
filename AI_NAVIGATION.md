# 🚀 AI-NAVIGATIONS-ANKER (MASTER)

## 🛡️ Die Persistence-Zone ("Safe Haven")
Dieser Bereich ist von System-Wiederherstellungen (Restores) **ausgeschlossen**. Hier liegt das Gedächtnis des Projekts, das auch nach einem "Rollback" der Code-Dateien erhalten bleiben muss.

- **📜 Master-Journal:** [save/audit/communication_journal.md](file:///c:/Users/heinz/Desktop/Gravity%20Claw/save/audit/communication_journal.md)
- **📋 Fortschritt & Tasks:** [save/context/task.md](file:///c:/Users/heinz/Desktop/Gravity%20Claw/save/context/task.md)
- **🧠 Langzeit-Gedächtnis:** [save/memory.md](file:///c:/Users/heinz/Desktop/Gravity%20Claw/save/memory.md)
- **📊 Diagnose & Logs:** [save/diagnostics.log](file:///c:/Users/heinz/Desktop/Gravity%20Claw/save/diagnostics.log)

---

## 🧭 Governance & Regeln
1.  **Stabilität geht vor Schnelligkeit**: Halte dich zwingend an die **[STABILITY_DIRECTIVE.md](STABILITY_DIRECTIVE.md)**.
2.  **Checkpoints nutzen**: Erstelle mit dem `checkpoint` Tool ein Backup, **BEVOR** du Dateien in `src/` oder `public/` änderst.
3.  **Journal-Pflicht**: Jede Änderung muss im Master-Journal (Ref #v2.XXXX) dokumentiert werden.
4.  **🛡️ Hard-Guard Pre-Flight**: Führe VOR JEDER Dateiänderung und VOR JEDEM Journal-Eintrag `scripts/validate-journal.ps1` aus.
5.  **Sequential Integrity**: Das Picken der nächsten ID erfordert zwingend das Lesen des Journal-Endes (`view_file`).

## 🤖 Agenten-Stabilität (Crash-Prävention)
- Nutze für Log-Dateien immer PowerShell `Get-Content`, NIEMALS `view_file` (wegen UTF-16 Absturz-Gefahr).
- Halte die Context-Window sauber: Schließe unbenötigte Tabs und applye Änderungen zeitnah.
- Bei "Agent terminated" Fehlern: Prüfe den Arbeitsspeicher des Browsers/Editors.

**Führe bei jedem Start einen "Self-Test" durch (Prüfung von `save/bot.lock`, `save/diagnostics.log` und `scripts/validate-journal.ps1`).**
