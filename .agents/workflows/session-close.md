---
description: Standardized session-close routine for Project Gravity Claw.
---

# 🌙 Workflow: Session Closing Routine (/session-close)

This workflow ensures that every work session is concluded professionally, with all data synced, documented, and secured.

## Steps to Execute

### 1. Memory & State Sync (Internal)
- Ensure all new users/profiles are in `save/memory.sqlite`.
- Update `save/memory.md` with new "Fixed Facts" in German and English.
- Seed new semantic knowledge into the Vector Store.

### 1b. Code Integrity (Mandatory if code was touched)
- **Kompilierung:** Wenn TypeScript-Dateien (`.ts`) verändert wurden, MUSS zwingend `npm run build` ausgeführt werden.
- **Neustart-Anweisung:** Wenn Code verändert wurde, MUSS der User im Abschlussbericht explizit angewiesen werden, das Skript `scripts\restart_bot.bat` auszuführen. WICHTIG: Erinnere den User zwingend daran, das Skript per Rechtsklick "Als Administrator ausführen" zu starten, da ansonsten die alten Prozesse nicht beendet werden können ("Zugriff verweigert"). **Hebe diese Anweisung im Chat optisch stark hervor (z.B. in FETT)!** WARNUNG AN DIE KI: Führe dieses Skript NIEMALS selbst aus (Access Denied / Session 0 Isolation)! Weise NUR den User an, es manuell zu tun.

### 2. Audit & History Sync (Human-Readable)
- Update `save/audit/communication_journal.md` with a new entry (follow `.agents/templates/journal_entry.md`).
- Update `save/audit/lessons_learned.md` with any RCAs or insights from the session.
- **Sentinel Check-in:** Document any stability-critical fixes in `save/audit/sentinel_audit_system.md` using the SPM standard.
- **Hand-over:** Update `save/audit/next_session_todo.md` with open tasks or context for the next session.

### 3. Documentation & Localization (Bilingual)
- Verify that key new documentation (Statutes, Minutes, etc.) has an English version (`*_en.md`) in `save/association/` or `save/docs/`.
- Ensure `walkthrough.md` in the brain directory is up to date.

### 4. GitHub Synchronization (Security First)
// turbo
- Follow the `/github-sync` workflow:
  1. `git status` (Check for sensitive data).
  2. `git add .` (Whitelist new audit/docs/code).
  3. `git commit -m "🚀 Sync: [Brief Summary]"`
  4. `git push`

### 5. Final Verification (Completeness Check)
- **Journal Integrity:** Verify that the current session is logged as the latest entry.
- **Sequence Check:** Ensure version numbers are strictly 4-digits (e.g. `#v2.0014`) and continuous. Abweichende Formate wie `#v28.0` sind streng verboten.
- **Bilingual Check:** Confirm that all strategic decisions (like the newsletter logic) are available in both DE and EN.
- **Task Finalization:** Update `task.md` to mark all items as `[x]`.

### 6. Cleanup & Report
- Delete temporary scripts from `scripts/` or `tmp/`.
- Provide a final report to the user (via `notify_user` in German).

---
> [!TIP]
> **Always run this routine before saying "Gute Nacht" or ending a long session.**
