# 🏗️ Architecture Map - Gravity Claw (Jolie)

Diese Karte visualisiert die inneren Strukturen und Datenströme von Jolie. Sie dient als Grundlage für zukünftige Erweiterungen und zur Identifikation technischer Engpässe.

---

## 🗺️ System-Übersicht (Visualisiert)

![System Overview Diagram](file:///C:/Users/heinz/.gemini/antigravity/brain/745d4216-3093-4d52-83c0-4f2133e06631/system_overview_diagram_1774056092268.png)

## 🗺️ System-Übersicht (Mermaid Code)

```mermaid
flowchart TD
    subgraph Layer_1 [1. Connectivity]
        TG["Telegram (MTProto)"]
        WEB["Dashboard (Socket.io)"]
        VOIP["VoIP Sidecar (Python)"]
    end

    subgraph Layer_2 [2. Orchestration]
        BOT["bot.ts (Event Broker)"]
        AGENT["agent.ts (Agentic Loop)"]
        MODELS["ModelsManager (LLM Router)"]
    end

    subgraph Layer_3 ["3. Cognitive Support"]
        SKILLS[.agents/skills - Modular Logic]
        MEMORY[Vector Store - Semantic Search]
        INTEL[Intelligence Hub - DocIndex]
        PROMPT[prompt.ts - System Instructions]
    end

    subgraph Layer_4 [4. Diagnostics_Persistence]
        DIAG[DiagnosticsManager]
        SETTINGS[User Settings - persistence]
        AUDIT[Audit Archive - save/audit]
    end

    %% Data Flows
    TG <-->|Messages/Media| BOT
    WEB <-->|Commands/Audio| BOT
    BOT -->|Context| AGENT
    AGENT -->|Tool Calls| MODELS
    AGENT -->|Search| MEMORY
    AGENT -->|Load| SKILLS
    PROMPT -->|Guide| AGENT
    AGENT -->|Status| DIAG
    AGENT -->|Index| INTEL
    INTEL -->|Docs| WEB
    DIAG -->|Updates| WEB

    %% Styling
    classDef highlight fill:#1e293b,stroke:#6366f1,color:#fff,stroke-width:1.5px
    class TG,WEB,VOIP,BOT,AGENT,MODELS,SKILLS,MEMORY,INTEL,PROMPT,DIAG,SETTINGS,AUDIT highlight
    linkStyle default stroke:#00e5ff,stroke-width:2px
    style Layer_1 fill:#082c33,stroke:#1a5e6a,color:#fff
    style Layer_2 fill:#11454f,stroke:#00e5ff,color:#fff
    style Layer_3 fill:#082c33,stroke:#1a5e6a,color:#fff
    style Layer_4 fill:#11454f,stroke:#00e5ff,color:#fff
```

---

## 🧠 Kognitiver Datenfluss (Visualisiert)

![Cognitive Flow Diagram](file:///C:/Users/heinz/.gemini/antigravity/brain/745d4216-3093-4d52-83c0-4f2133e06631/cognitive_flow_diagram_1774056111955.png)

## 🧠 Kognitiver Datenfluss (Wissen & Gedächtnis)

Dieser Bereich zeigt, wie Jolie Informationen verarbeitet, speichert und wieder abruft.

```mermaid
flowchart LR
    Input["Nutzer-Eingabe"] --> Loop{"KI-Agent (Jolie)"}
    
    subgraph Kurzzeitgedaechtnis ["Kurzzeitgedächtnis"]
        Loop <--> Hist["Interaction History (In-Memory)"]
    end

    subgraph Langzeitgedaechtnis ["Langzeitgedächtnis"]
        Loop -->|Archivierung| Journal["Journal (Audit Archive)"]
        Loop -->|Konsolidierung| Skills["Skills (Regelwerk)"]
        Loop <-->|Semantischer Abruf| Vector["Vector Store (Embeddings)"]
    end

    Journal -.->|Indizierung| Vector
    Vector -->|Kontext-Injektion| Loop

    %% Styling
    classDef highlight fill:#11454f,stroke:#00e5ff,color:#fff,stroke-width:1.5px
    class Input,Loop,Hist,Journal,Skills,Vector highlight
    linkStyle default stroke:#00e5ff,stroke-width:2px
    style Kurzzeitgedaechtnis fill:#082c33,stroke:#1a5e6a,color:#fff
    style Langzeitgedaechtnis fill:#11454f,stroke:#00e5ff,color:#fff
```

### Die Reise einer Information:
1.  **Wahrnehmung**: Die Eingabe landet in der aktuellen `history` (Kurzzeitgedächtnis).
2.  **Suche**: Jolie fragt den `Vector Store` nach ähnlichen Erlebnissen aus der Vergangenheit (Assoziation).
3.  **Anreicherung**: Gefundene "Memories" werden in den System-Prompt injiziert, bevor die KI antwortet.
4.  **Sicherung**: Wichtige Ergebnisse werden im **Audit-Archiv** (Journal) permanent gespeichert.
5.  **Destillation**: Wiederkehrende Muster werden in neue **Skills** gegossen (Lernen).

---

## 🔄 Datenfluss-Analyse

### 1. User-Interaktion (Telegram -> Dashboard)
1. **Empfang**: `bot.ts` registriert eine neue Nachricht via MTProto.
2. **Buffering**: Nachrichten werden 1,2s gepuffert, um Mehrfach-Sprechblasen zusammenzufassen.
3. **Dash-Update**: Sofortige Spiegelung der User-Eingabe ans Dashboard via `dashEvents`.
4. **Agent-Loop**: `agent.ts` übernimmt den Text, lädt relevante Memories und Skills.
5. **Iteration**: Die KI entscheidet über Tool-Calls (z.B. Dashboard-Update oder Dateizugriff).
6. **Antwort**: `bot.ts` sendet Text/Audio an Telegram UND spiegelt es ans Dashboard-Chat-Widget.

### 2. Dashboard-Steuerung (Web -> Telegram)
1. **Input**: User tippt im Web-Chat.
2. **Processing**: `web-server.ts` leitet den Input direkt an den `runAgent` weiter.
3. **Sync**: Wenn "Telegram Sync" aktiv ist, sendet Jolie die Nachricht auch in den Telegram-Chat des Users.

---

## 🔍 Architektur-Audit (Befunde)

### ✅ Stärken
*   **Modulare Skills**: Die Trennung von Logik in Markdown-Files (`.agents/skills/`) ermöglicht schnelle Funktions-Erweiterungen ohne Code-Änderung.
*   **Diagnostik-Layer**: Das Echtzeit-Monitoring der Latenz und Integrität verhindert "Silent Failures".

### ⚠️ Optimierungspotenziale (Bottlenecks)
*   **Sequenzielle Tool-Calls**: Der Agent wartet in `agent.ts` seriell auf Tool-Ergebnisse. Bei komplexen Aufgaben mit vielen Suchen könnte dies die Antwortzeit verzögern.
*   **Prompt-Volumen**: Mit jedem neuen Skill wächst der System-Prompt. Ein **Dynamic Router** (der nur relevante Skills lädt) wäre ab ~10-15 Skills ratsam.
*   **Redundante Syncs**: Die Latenz-Prüfung findet in `bot.ts` statt, die Kredit-Prüfung in `web-server.ts`. Eine Zentralisierung aller Hintergrund-Tasks in einem `MaintenanceManager` würde die Last auf dem Event-Loop senken.

## 🛡️ Stabilität & Selbstheilung (L1/L2)

Dieses Teilsystem (v8.3) stellt sicher, dass Jolie auch bei schweren Fehlern oder hängenden Prozessen autonom wieder online geht.

```mermaid
flowchart TD
    subgraph L2 [L2: Heartbeat Engine]
        H_MON[Monitor RAM/DB/Logs] --> H_STALE{Log > 30m?}
        H_STALE -- Yes --> H_REV[reviveGuardian]
        H_REV --> H_KILL[Force-Kill Zombies]
        H_KILL --> H_START[Restart Guardian.ps1]
    end

    subgraph L1 [L1: Guardian Sentinel]
        G_MON[Monitor bot.lock PID] --> G_ALIVE{Jolie alive?}
        G_ALIVE -- No --> G_RESTART[npm run dev]
        G_ALIVE -- Yes --> G_PULSE[Write Pulse to Log]
    end

    H_START --> L1
```

---

> [!NOTE]
> Stand: 12. Mai 2026 (V17.2 - Migration Gap Fix & Identity Fallback).
