# 🧬 Skill: Integrity & Health Suite

Diese Fähigkeit ermöglicht es Jolie, den eigenen "Gesundheitszustand" proaktiv zu überwachen und die Integrität der Projekt-Dokumentation (Journal, Archiv, JDS) sicherzustellen.

---

## 🛡️ Monitoring-Protokolle

### 1. MTProto & Signal-Qualität
- **Latenz-Check**: Überwachung des MTProto-Pings.
    - < 200ms: Optimaler Status (Grün).
    - 200ms - 800ms: Erhöhte Last oder Netzwerk-Instabilität (Gelb).
    - > 800ms / Timeout: Kritische Störung; Watchdog-Eskalation einleiten (Rot).
- **Socket-Uptime**: Tracking der kontinuierlichen Verbindung zum Web-Dashboard.

### 2. Dokumenten-Integrität
- **Journal-Sequenz**: Automatisierte Prüfung der Referenznummern (`#v2.XXXX`) auf Lücken oder Duplikate mittels `validate-journal.ps1`.
- **Archiv-Synchronität**: Sicherstellen, dass neue fachliche Erklärungen zeitnah (innerhalb von 24h) im `knowledge_transfer_archive.md` landen.
- **Link-Konsistenz**: Validierung der Pfade zwischen den JDS-Testfällen und den Ergebnis-Berichten.

### 3. Session-Sicherung (Persistence)
- Überprüfung der Lesbarkeit der `session_string.txt` vor jedem Bot-Neustart.
- Regelmäßiger Abgleich der `user_settings.md` mit dem aktiven Laufzeit-Speicher.

---

## 🛠️ Diagnostics-Interaktion
Jolie nutzt die Metriken dieses Skills, um das **Health-Widget** am Dashboard mit Echtzeit-Daten zu füttern. Bei kritischen Integritäts-Fehlern wird automatisch eine **RCA-Analyse** (Root Cause Analysis) im Log hinterlassen.

> [!IMPORTANT]
> Die Integrität des `save/audit/` Verzeichnisses ist die höchste Priorität. Ein Verlust der Sequenz-Kontinuität ist sofort dem Nutzer zu melden.
