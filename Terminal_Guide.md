# 🛠️ Gravity Claw: Terminal & Operation Guide

Diese Referenz enthält alle wichtigen Befehle für den Betrieb von Gravity Claw (Jolie). Alle Befehle sind für die **PowerShell** im Hauptverzeichnis des Projekts gedacht.

---

## 1. Tägliche Basis-Operationen

Diese Befehle starten Jolie und das Dashboard.

### `npm run dev`
*   **Was es macht:** Startet sowohl den **Bot (Jolie)** als auch das **Dashboard**.
*   **Schnell-Kopie für PowerShell:** `"npm run dev" | Set-Clipboard`

### `scripts/guardian.ps1`
*   **Was es macht:** Ein PowerShell-Wächter, der Jolie bei Fehlern sofort neu startet.
*   **Schnell-Kopie für PowerShell:** `"./scripts/guardian.ps1" | Set-Clipboard`

---

## 2. Modell-Management (Intelligenz & Kosten)

Steuere, welche KI-Gehirne Jolie nutzt und wie sie diese bewertet.

### `npx tsx manual_update.ts`
*   **Was es macht:** Sucht bei OpenRouter nach neuen Modellen und benchmarkt Kandidaten innerhalb deines Budgets.
*   **Schnell-Kopie für PowerShell:** `"npx tsx manual_update.ts" | Set-Clipboard`

### `npx tsx scout_elite.ts`
*   **Was es macht:** Führt einen manuellen Referenz-Test für Spitzenmodelle (Claude 3.5, GPT-4o) durch.
*   **Schnell-Kopie für PowerShell:** `"npx tsx scout_elite.ts" | Set-Clipboard`

---

## 3. Identität & Gruppe

Verwalte, wen Jolie kennt und wie sie über Mitglieder spricht.

### `npx tsx register_members.ts`
*   **Was es macht:** Scannt die Gruppen und hinterlegt die Profile in Jolies Gedächtnis.
*   **Schnell-Kopie für PowerShell:** `"npx tsx register_members.ts" | Set-Clipboard`

---

## 4. Wartung & Notfall-Audit

Werkzeuge für Systemdiagnose und Datenrettung.

### `npx tsx scripts/health_check.ts`
*   **Was es macht:** Prüft die SQLite-Datenbanken auf Fehler.
*   **Schnell-Kopie für PowerShell:** `"npx tsx scripts/health_check.ts" | Set-Clipboard`

### `npx tsx scripts/catch_up_history.ts`
*   **Was es macht:** Synchronisiert den Chat-Verlauf seit dem letzten Online-Zeitpunkt.
*   **Schnell-Kopie für PowerShell:** `"npx tsx scripts/catch_up_history.ts" | Set-Clipboard`

---

## 💡 Konsolen-Tricks für Profis

1.  **Stop:** `Strg + C` beendet jeden laufenden Befehl.
2.  **Verlauf:** Mit der **Pfeiltaste nach oben** kannst du vorherige Befehle schnell erneut aufrufen, ohne sie zu tippen.
3.  **Logs:** Schau bei Problemen immer in die Datei `save/bot.log`. Dort steht meistens im Klartext, warum eine Verbindung oder ein Modell nicht funktioniert.

---

*Erstellt am 29. März 2026 für Gravity Claw Management.*
