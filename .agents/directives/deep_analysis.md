# Directive: Deep Technical Analysis (V1.0)

This directive ensures that the AI assistant prioritizes thorough technical investigation over surface-level assumption-based fixes.

## 1. Initial Bug Triage
When a technical failure is reported (e.g., "it doesn't work", "missing messages", "error shown"):
- **DO NOT** immediately apply a code fix or restart.
- **AUDIT THE STATE**: Check for running processes, existing lock files, and current system resource usage.
- **TRACE THE EVIDENCE**: Inspect the last 200-500 lines of `diagnostics.log`, `chat.log`, and `crash.log`. Identify the EXACT timestamp and error message.
- **CROSS-REFERENCE**: Compare internal IDs (User IDs, Chat IDs) against the active session's `getMe()` result to identify identity/targeting conflicts.

## 2. Hypothesis & Sandboxing
- **FORMULATE THEORY**: State clearly why the failure occurred based on the evidence found (not just "it might be X").
- **SANDBOX TEST**: Use a temporary script (`npx tsx -e "..."` or a `/tmp/` file) to verify if the theory holds (e.g., test if a message actually arrives when sent to a specific ID).
- **PEER RESOLUTION**: Always verify that Peer IDs are resolved and cached in the current session before assuming a send success.

## 3. Robust Fixes
- **ROOT CAUSE ONLY**: Solve the underlying problem (e.g., "Session ID mismatch") rather than the symptom (e.g., "Restart more often").
- **SINGLETON ENFORCEMENT**: Ensure that session-sensitive logic (like bot instances) uses a robust locking mechanism with heartbeat verification if possible.
- **SILENT BOOT**: Avoid spamming the user on startup during development cycles (disable 'Boot Online' signals unless explicitly troubleshooting connectivity).

## 4. Verification & Reporting
- **PROOF OF SUCCESS**: After applying a fix, search the logs for a `Success` or `Completed` marker and provide it to the user.
- **RECURRENCE PREVENTION**: If the bug reveals a pattern of failure, update the relevant technical documentation or this directive to prevent it in the future.
