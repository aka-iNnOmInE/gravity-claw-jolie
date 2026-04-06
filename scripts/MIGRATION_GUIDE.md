# 👑 Module M: Migration Guide (V11.2)

Diese Datei dient als Handover für die Fortsetzung der historischen Gedächtnis-Migration.

## Aktueller Status (07.04.2026, 00:10 Uhr)
- **Channel**: Local EUC group rides
- **Modell bisher**: Gemini 3.1 Pro (High Fidelity)
- **Fortschritt**: Oktober 2024 bis **15. März 2025**
- **Fakten**: 478 aktive persona-bezogene Fakten extrahiert.
- **Datenbasis**: 3.005 Nachrichten lokal in `group_logs.sqlite` geladen.

## So machst du weiter
Sobald die **Gemini 3.1 Pro (oder Opus)** Quota wieder verfügbar ist:

1.  Stelle sicher, dass in den Einstellungen das **High-Tier Modell** aktiv ist.
2.  Führe den folgenden Befehl im Terminal aus:
    ```bash
    npx tsx scripts/migrate_channel.ts
    ```
3.  Das Skript erkennt automatisch den Checkpoint (März 2025) und macht exakt dort weiter.

## Warum wir gestoppt haben
Wir haben bei März 2025 gestoppt, um die **Datenqualität** zu wahren. Ein Wechsel auf Gemini Flash hätte die Zuverlässigkeit der Personen-Zuordnung (Wer fährt welches Rad?) gefährdet.

---
*Status-Bericht erstellt von Antigravity (V11.2)*
