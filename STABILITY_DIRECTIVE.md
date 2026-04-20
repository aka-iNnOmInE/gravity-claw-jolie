# 🛡️ STABILITY DIRECTIVE

This document defines the core stability requirements for Jolie (Gravity Claw). 
Any AI agent (including Antigravity) must follow these rules to prevent breaking the live bot.
Every1. **Stabilität geht vor Schnelligkeit**: Halte dich zwingend an die **[STABILITY_DIRECTIVE.md](STABILITY_DIRECTIVE.md)** und die **[DEEP_ANALYSIS_DIRECTIVE.md](DEEP_ANALYSIS_DIRECTIVE.md)**.

## 1. Locked Dependencies
- **Strict Pinning**: All dependencies in `package.json` must use exact versions. No `^` or `~`.
- **Telegram Library**: Use `telegram` version `2.26.22`. Modern versions (3.x) are incompatible with the current session handling logic.

## 2. Polling Resilience
- **Persistent Handled IDs**: Message IDs must be saved to `save/handled_messages.json` immediately when identified to prevent replay loops.
- **Mark as Read**: Always call `client.markAsRead` even on processing failure to clear the upstream queue.

## 3. Tool Loop Prevention
- **Agent Iterations**: `config.maxAgentIterations` (default 15) must be respected. 
- **Graceful Failure**: If the agent limit is hit, return a partial response instead of a generic error.
- **Explicit Search Results**: Tools like `access_group_chat` must return helpful "next step" hints to the LLM if no results are found, to prevent "fishing" loops.
- **Loop Prevention**: Tools must not echo terminal output back into the AI context if it contains recurring protocol logs (e.g. GramJS traces).
- **Log Suppression**: Protocol-level traces (Pings, Reconnections) must go to files ONLY. Only CRITICAL ERRORS are allowed in the console to prevent Agent buffer overflows.

## 4. Error Rate Limiting (E3 Storms)
- **Flood Control**: The bot must not send more than 3 error replies per minute to avoid flooding chats during API outages.

## 5. Vision Safety
- **Image Purging**: Large image data must be purged from the in-memory history immediately after the LLM call to save memory and token context.

## 6. Journaling & Documentation
- **Primary Journal**: The authentic project journal is [save/audit/communication_journal.md](save/audit/communication_journal.md). 
- **Shadow Prevention**: DO NOT create or use 'shadow' journals in session brain directories. Always read the master journal from the project root at session start.
- **Append-Only Governance**: New entries must be APPENDED. Modifying or deleting legacy entries in the Journal or the Lessons Learned archive is strictly forbidden.
- **🛡️ Integrity Hard-Guard (Journal & Lessons Learned)**:
    - Every AI agent MUST run `scripts/validate-journal.ps1` BEFORE and AFTER adding an entry.
    - **ID-Peeking Requirement**: Agents MUST read the last entry of BOTH files to verify the next sequence ID and ensure cross-file synchronization.
    - **Gap Detection**: Any detected gap or sync-mismatch is a CRITICAL GOVERNANCE VIOLATION.
- **🧠 Lessons Learned Archive**: JEDER Journaleintrag (unabhängig vom Typ) erfordert zwingend einen korrespondierenden Eintrag in [save/audit/lessons_learned.md](save/audit/lessons_learned.md) gemäß der Fire/Burn/Learn-Struktur. Jeder technische Meilenstein gilt erst dann als "Done", wenn beide Archive synchron aktualisiert wurden.
- **🚫 Ausnahme-Protokoll**: Ausnahmen von der Dokumentationspflicht erfolgen ausschließlich durch explizite Anweisung des Nutzers. In diesem Fall findet für den betreffenden Punkt **keine** Dokumentation statt (auch kein Vermerk über die Ausnahme im Journal).
- **Local vs Project**: `save/memory.md` is for technical node status only. Project-wide context belongs in the communication journal.

## 7. Plan-First Approach (Orchestration)
- **Task Decomposition**: Complex requests must result in a `plan.json` (sub-tasks) first.
- **Save Points**: Atomic checkpoints (`checkpoint` tool) are MANDATORY before executing any plan that modifies >2 core files.
- **Manager Review**: Plans should be displayed on the 'Shared Surface' (Dashboard) for oversight.

## 8. The Holy Sanctuary (Persistence)
- **Excluded Folders**: The `save/` directory (Audit, Context, Memory, Checkpoints, Logs) MUST be excluded from all code-level restores or zip rollbacks.
- **Incident Reports**: Every system restore must be documented in `save/audit/communication_journal.md` BEFORE it is executed, ensuring a persistent audit trail of why the "time travel" occurred.

## 9. Encoding Standards
- **Strict UTF-8**: Alle Projektdateien (Code, Audit-Logs, Journal, Lessons Learned) MÜSSEN zwingend im UTF-8 Format (ohne BOM) gespeichert werden.
- **Verbot von Legacy-Encodings**: Die Nutzung von UTF-16, ANSI oder anderen regionalen Zeichensätzen ist streng untersagt, um die Kompatibilität zwischen PowerShell, Node.js und KI-Agenten zu gewähren.
- **Sonderzeichen-Integrität**: Deutsche Umlaute (ä, ö, ü, ß) und Symbole müssen korrekt kodiert sein. JEDER Agent muss beim Schreiben von Dateien sicherstellen, dass die Kodierung nicht beschädigt wird (keine "Broken UTF-8" Sequenzen wie "Y'o").
- **Verification Requirement**: Nach massiven Datei-Edits in Audit-Logs ist die Lesbarkeit der Umlaute via Terminal (`Get-Content`) stichprobenartig zu prüfen.
