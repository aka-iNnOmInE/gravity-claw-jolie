# Debugging Log - 2026-05-12

## Issue
Migration lief scheinbar korrekt (Watchdog ohne Stall, Loop ohne Fehler), aber seit April 2026 wurden keine neuen Fakten extrahiert. 1.661 Nachrichten in 135 Threads wurden ohne LLM-Verarbeitung übersprungen.

## Root Causes
1. **Watchdog Kill-Schleife**: Watchdog terminierte Loops fälschlicherweise bei checkAndHeal().
2. **False STALL bei Tail-Gap**: Tail-Gap Zeitüberschreitungen verursachten falsche Stall-Erkennungen.
3. **GAP BRIDGE**: In `src/migration_service.ts` schob der GAP-BRIDGE-Mechanismus den `last_processed_timestamp` vor, ohne Nachrichten an das LLM zu senden, was zu "silent data loss" führte.
4. **Watchdog Loop Spawn**: Loops wurden nur nach einem 45-Min-Stall gespawnt, nicht wenn kein Loop lief.
5. **NULL user_id**: Für RogerEUC (100%) und andere Kanäle (35%) war `user_id` null. Der Identity-Block in `migration_service.ts` verwarf diese Fakten lautlos.

## Fixes (V17.2)
1. `isRunning` Re-Entry Guard in `migration_watchdog.ts` eingefügt.
2. `isTailGap -> skip stall check` in `migration_watchdog.ts` eingebaut.
3. **GAP BRIDGE entfernt** (Zeilen 160-165 in `migration_service.ts`). Wenn `messages.length === 0`, bleibt der Cursor unverändert.
4. **Sofort-Spawn**: Watchdog startet sofort einen Loop, wenn für ein BASIC SYNC Target keiner läuft.
5. **Identity Fallback**: In `migration_service.ts` (Zeilen 228-235) wird nun bei fehlender `user_id` auf den `user_name` mit dem Prefix `NAME:` zurückgegriffen, anstatt den Fakt komplett zu verwerfen.

## Recovery
- 135 Threads wurden über `rollback_all_channels.cjs` auf den Stand vor dem "GAP BRIDGE"-Schaden zurückgesetzt.
- Die Migration wurde erfolgreich durchgeführt. 
- Ergebnisse: EUC AT (+28), Local EUC (+32), EUC Tires (+37), RogerEUC (+13). Alle 4 Kanäle sind nun auf dem Stand von HEUTE.
