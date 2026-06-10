# 🛡️ Jolie Guard-System & Stabilitäts-Governance

Dieses Kapitel dokumentiert die Überwachungs-Architektur, die Selbstheilungs-Mechanismen und die Kommunikation des Stabilitäts-Management-Systems von Gravity Claw.

## 1. Überwachte Dienste & Instanzen

Das System besteht aus drei ineinandergreifenden Schichten:

| Schicht | Dienst | Aufgabe | Intervall |
| :--- | :--- | :--- | :--- |
| **L1 (Watchdog)** | `guardian.ps1` | Überwacht den Node-Prozess von außen. Startet Jolie neu, wenn der Prozess stirbt oder der Puls ausbleibt. | 60s |
| **L2 (Pulse)** | `HeartbeatEngine` | Internes Monitoring von RAM, Datenbanken, Telegram-Verbindung und Event-Loop-Lag. | 5 Min |
| **L3 (Audit)** | `IntegrityCheck` | Tiefenprüfung der SQLite-Integrität, Port-Exposition und Zombie-Prozesse. | Systemstart / Manuell |

## 2. Telegram-Meldungen & Wortlaute

Hier findest du eine Übersicht der Meldungen, die Jolie in deinem privaten Chat ausgibt:

### ⚠️ [SYSTEM] Heartbeat-Warnung
Dies sind informative Warnungen, die kein sofortiges Handeln erfordern, aber auf Ressourcen-Engpässe hinweisen.
*   **Wortlaut:** `guardian: Guardian reagiert nicht (letzter Eintrag vor X Min.)`
*   **Bedeutung:** Der externe Wächter-Prozess scheint zu hängen. Jolie versucht, ihn autonom zu reaktivieren (Revival).
*   **Wortlaut:** `ram: RAM-Verbrauch hoch: X%`
*   **Bedeutung:** Jolie verbraucht mehr als 85% des zugewiesenen Speichers (ca. 4GB Limit).

### ✨ [SYSTEM] Recovery-Aktion
Wird gesendet, wenn Jolie eine aktive Selbstheilung einleitet.
*   **Wortlaut:** `Der Guardian reagiert seit X Min. nicht. Jolie startet den Wächter jetzt autonom neu...`
*   **Häufigkeit:** Nur wenn der L1-Watchdog hängen bleibt.

### 🛡️ Selbstheilung abgeschlossen!
Erscheint nach einem automatischen Neustart (z.B. nach einem Absturz oder Hänger).
*   **Wortlaut:** `Ich hatte einen Silent-Hang und wurde automatisch neu gestartet.`
*   **Timing:** Unmittelbar nach dem Bot-Reboot.

### ✅ System gesund.
Die Kurzform des System-Selbsttests.
*   **Wortlaut:** `✅ System gesund.`
*   **Bedeutung:** Alle Datenbanken (Memory, Logs, Chat) sind integer und alle Sicherheitsparameter (Ports, .env) sind im grünen Bereich.

## 3. Selbstheilungs-Logik (Visualisiert)

```mermaid
flowchart TD
    subgraph L2_Monitoring [L2: Heartbeat Engine]
        A[Check guardian.log Age] --> B{Age > 30m?}
        B -- No --> C[Status: OK]
        B -- Yes --> D[Trigger reviveGuardian]
    end

    subgraph L1_Recovery [Recovery: Anti-Zombie Loop]
        D --> E[Scan for stale guardian.ps1 processes]
        E --> F{Processes found?}
        F -- Yes --> G[Force-Kill Zombie PIDs]
        G --> H[Spawn fresh guardian.ps1]
        F -- No --> H
    end

    subgraph L1_Guardian [L1: Guardian Watchdog]
        H --> I[Monitor bot.lock / Node PID]
        I --> J{Bot alive?}
        J -- No --> K[Restart npm run dev]
        J -- Yes --> L[Write 'Pulse' to log]
        L --> I
    end

    %% Styles
    classDef recovery fill:#11454f,stroke:#00e5ff,color:#fff
    class G,H,K recovery
```

## 4. Details zur Selbstheilung (Revival & Cleanup)

*   **Stale-Status:** Wenn der Guardian länger als **30 Minuten** (Schwellenwert v8.2) keinen Log-Eintrag schreibt, gilt er als "Stale".
*   **Auto-Revival (V8.3):** Jolie führt nun einen **Force-Kill** auf alle hängengebliebenen `powershell`-Instanzen des Guardians aus, bevor ein neuer Prozess gestartet wird. Dies löst den "Zombie-Deadlock", bei dem ein hängender Wächter den Neustart blockiert hat.
*   **Zombie-Cleanup:** Bei jedem Systemstart prüft Jolie auf verwaiste `node.exe` Prozesse und bereinigt diese, um Speicherlecks zu verhindern.

## 5. Warum der System-Selbsttest?

Der Selbsttest (`IntegrityCheck`) wurde eingeführt, um schleichende Korruption in den Datenbanken zu verhindern. 
*   Er wird **immer** beim Booten ausgeführt.
*   Er kann manuell über das Dashboard (Security Tab) getriggert werden.
*   **Neu (v8.3):** Bei fehlerfreiem Verlauf wird nur noch eine ultrakompakte Erfolgsmeldung ausgegeben, um das "Rauschen" im Chat zu minimieren.

---
*Dokumentation aktualisiert durch Antigravity am 09.04.2026.*
*Governance-Status: AKTIV (v8.3 - Anti-Zombie Hardening)*
