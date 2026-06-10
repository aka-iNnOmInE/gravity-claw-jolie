# 🦊 Jolie Modell-Entscheidungslogik (OpenRouter Governance)

![Jolie Model Selection Flowchart](file:///C:/Users/heinz/.gemini/antigravity/brain/ebf32079-0b97-4810-a435-3ce1e328a00a/jolie_model_selection_v2_flowchart_1774727733404.png)

Dieses Dokument beschreibt den Entscheidungsprozess, den Jolie bei jeder Anfrage durchläuft, um das optimalste KI-Modell auszuwählen.

## 1. Überblick der Entscheidungsebenen

Jolie wählt Modelle nicht zufällig, sondern nach einem strengen Filter- und Bewertungssystem:

| Phase | Kriterium | Beschreibung |
| :--- | :--- | :--- |
| **P1: Hard-Filter** | Preis & Vision | Modell muss unter dem Budget-Limit (Dashboard) liegen und ggf. Bilder (Vision) verstehen. |
| **P2: Status-Check** | Cooldown & Drought | Modelle mit Fehlern in den letzten 10 Min. oder aktivem "Drought-Lock" werden übersprungen. |
| **P3: Intelligence** | **60/40 Scoring** | **Kern-Logik (Neu v3.11):** Gewichtung aus 60% lokalen Benchmarks und 40% Marktreputation (Elo, MMLU). |
| **P4: Efficiency** | Latenz & Preis | Bei Punktegleichstand gewinnt das schnellste und günstigste Modell. |

## 2. Der Entscheidungs-Flowchart

```mermaid
graph TD
    Start[📥 Nutzeranfrage] --> Info[Kategorie & Budget laden]
    Info --> Score[⚖️ Intelligence-First Scoring 60/40]
    Score --> Loop{Suche bestes verfügbares Modell}
    
    Loop -- Filter-Pass --> Select[🔍 Modell gefunden?]
    Select -- Ja --> Try[🚀 Modell-Aufruf]
    Select -- Nein --> Negotiate[💸 Budget-Verhandlung]
    
    Negotiate -- "Heinz sagt Ja" --> Premium[💎 Einmaliger High-End Payload]
    Premium --> TaskFinish[✅ Task beendet]
    TaskFinish --> Return[🔁 Rückkehr zum Standard-Budget]
    Return --> Info
    
    Negotiate -- "Nein / Keine Antwort" --> Limit[🛡️ Limit-Modus (Free only)]
    Limit --> Loop
    
    Try -- Erfolg --> Success[🌟 Mark as Success / Update Local Score]
    Try -- Fehler --> Fail[🛑 Mark as Failed / 10m Cooldown]
    Fail --> Retry{< 3 Versuche?}
    Retry -- Ja --> Loop
    Retry -- Nein --> Negotiate
```

## 3. Intelligence-First Governance (v3.11 Standard)

In der `src/models_manager.ts` ist nun die **Absolute Intelligenz** die primäre Metrik:

- **Die Formel**: `Score = (Lokaler_Erfolg * 0.6) + (Markt_Reputation * 0.4) - Latenz_Malus`.
- **Markt-Bewertung**: Wir nutzen globale Benchmarks (Elo, MMLU), um High-End Modellen (Claude 3.5, GPT-4o) einen Startvorteil zu geben, auch wenn sie lokal noch nicht oft getestet wurden.
- **Lokale Validierung**: Je öfter Jolie ein Modell erfolgreich nutzt, desto stärker steigt sein lokaler Score-Anteil.
- **Preis-Sensivität**: Jolie wählt immer das **beste** Modell innerhalb deiner gesetzten Budgetgrenze. Wenn ein Gratis-Modell durch exzellente lokale Werte und gute Marktreputation punktet, wird es bevorzugt – aber nie auf Kosten der Qualität.

---

**V42 Anti-Echo Release**: Diese Logik stellt sicher, dass Jolie immer das schärfste verfügbare Werkzeug wählt, ohne dein Budget unnötig zu strapazieren. 🛡️🧠📊

---

**Anti-Hinweis**: Diese Logik sorgt dafür, dass deine OpenRouter-Credits nur dann verbraucht werden, wenn die Gratis-Modelle übernutzt oder für die Aufgabe zu schwach sind. 🛡️💰
