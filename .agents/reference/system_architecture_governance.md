# 🛡️ Jolie Guard-System & Stabilitäts-Governance

Dieses Dokument erläutert das mehrstufige Sicherheitskonzept (Guardsystem), das Jolie vor Abstürzen, "Silent Hangs" und Port-Konflikten schützt.

## 1. Überwachte Dienste & Trigger

Das System arbeitet mit vier Verteidigungslinien:

| Schutzschicht | Dienst / Prozess | Trigger (Wann wird eingegriffen?) | Maßnahme |
| :--- | :--- | :--- | :--- |
| **L0: Integrity Guard** | `src/integrity_check.ts` | Bot-Startup (nach Crash/Reboot) | Führt `PRAGMA integrity_check` aus; meldet Status via Telegram |
| **L1: Externer Guardian** | `guardian.ps1` | `/health` Endpoint antwortet nicht (Timeout > 60s) | Beendet alle Node-Prozesse; Kaltstart via `npm run dev`; Windows-Desktop-Notiz |
| **L2: Interner Watchdog** | `src/bot.ts` | Disconnect oder >5 Min. keine Telegram-Events ("Silent Gap") | MTProto-Socket Reset (`disconnect` -> `connect`) |
| **L3: Performance Guard** | `MaintenanceManager` | Event-Loop Lag > 2000ms | Trace in `diagnostics.log`; Warnung im Dashboard |
| **L4: Boot-Sicherung** | `src/index.ts` | `EADDRINUSE` (Port 3000 bereits belegt) | Port-Rescue: Findet PID des Blockierers und beendet diesen |

## 2. Der Wiederherstellungs-Flow (Logic Flow)

```mermaid
graph TD
    A[🏁 Windows Start / System läuft] --> B{L1: External Watchdog}
    B -- Health Test (FAIL) --> D[🛑 Prozess-Kill]
    D -- Desktop Info --> E[🚀 Automatischer Neustart]
    
    B -- Health Test (OK) --> C[Bot läuft normal]
    C --> F{L2: Internal Watchdog}
    F -- Online / Events da --> C
    F -- Silent Hang / Disconnect --> G[📡 Socket Reset]
    G --> C
    
    E --> H{L4: Boot Check}
    H -- Port Belegt --> J[🛠️ Port Rescue]
    J --> K[Kill Blockierer-PID]
    K --> E
    
    H -- Port Frei --> BOOT[🪐 Boot Entry]
    BOOT --> L0{L0: Integrity Guard}
    L0 -- Audit OK / FAIL --> I[✅ Jolie Online]
    I -- Telegram Report --> USER((👤 Nutzer))
    
    I --> L{L3: Perf. Monitor}
    L -- Lag > 2s --> M[⚠️ Dashboard Warnung]
    L -- Normal --> I
```

## 3. Autostart-Routine bei Computer-Reboot

Das Ineinandergreifen funktioniert wie folgt:

1.  **Windows Task Scheduler**: Eine Aufgabe namens "Project Gravity Claw Watchdog" ist so konfiguriert, dass sie beim Systemstart (oder in regelmäßigen Intervallen) das Skript `scripts/watchdog.ps1` ausführt.
2.  **Die Initialprüfung**: Der Watchdog versucht, Jolie über die interne API (`localhost:3000/health`) zu erreichen.
3.  **Die Initialisierung**: Nach einem Reboot schlägt dieser Test fehl. Der Watchdog erkennt den "Down-State" und löst den Befehl `npx tsx src/index.ts` (oder `npm run dev`) aus.
4.  **Die Selbstheilung**: Falls noch "Geister-Prozesse" von vor dem Reboot den Port blockieren, greift die **Phase L4 (Port Rescue)** und räumt den Port frei, bevor Jolie final startet.

---

**Anti-Hinweis**: Dieses Dokument wurde auf Wunsch des Nutzers im permanenten `save/audit/` Verzeichnis zur schnellen Referenz abgelegt.
