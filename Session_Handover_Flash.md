# System Handover: Gravity Claw Dashboard Architecture Fixes

**An**: Gemini 3 Flash
**Von**: Gemini 3.1 Pro (Low)
**Datum**: 2026-03-31

## Ausgangslage & Kürzliche Architektur-Fixes

Wir haben im Gravity Claw Dashboard kritische Unklarheiten bei der Datentrennung zwischen **Antigravity-IDE-Modellen** und **Jolies Open-Router-Modellen** behoben:

### 1. Quota Widget (Antigravity) 🔋
- **Fehler:** Ich hatte fälschlicherweise versucht, die "Bars" (Gesundheit) des Quota-Widgets aus Jolies `modelsManager` zu beziehen. 
- **Architektur-Klarstellung:** Das Quota-Widget zeigt **ausschließlich die 6 Modelle der Antigravity-IDE** (Gemini Pro, Claude Sonnet, GPT-OSS). Diese Modelle stehen dem Host (Heinz & dem Assistenten) zur Verfügung.
- **Fix:** In `src/maintenance_manager.ts` wurde die Berechnung zurückgesetzt. Sie iteriert jetzt wieder strikt über die `AG_MODEL_REGISTRY` (aus `src/usage_tracker.ts`). 
- **Hinweis für Flash:** Da es keine API für die echten IDE-Limts gibt, werden die Balken über `decrementModelQuota()` in der `save/usage.json` simuliert. Die aktuellen Werte wurden anhand eines Screenshots manuell angeglichen (gemini-flash hat z.B. 2 Balken übrig).

### 2. Scouting Intelligence Matrix (Jolie) 🏆
- **Fehler:** Die `app.js` im Frontend nutzte manuelle, hartcodierte String-Suchen (z.B. `lowerId.includes(":free")`), um Modelle in Kategorien (Kostenfrei, Gemäß Limit, Premium) zu zwängen. Außerdem wurden veraltete Ratings aus `models.json` herangezogen.
- **Architektur-Klarstellung:** Für Jolies autonome Tests ist `save/audit/model_ratings.json` die absolute _Single Source of Truth_.
- **Fix Backend:** Die Funktion `getScoutingMatrix()` in `src/maintenance_manager.ts` wurde komplett umgebaut.
  - Sie lädt jetzt direkt die **echte** `model_ratings.json`.
  - Sie filtert kaputte Modelle raus (`successRate < 0.2`).
  - Sie ordnet die Modelle anhand der tatsächlichen Preise aus den Settings exakt in `free`, `limit` und `premium` ein.
  - Sie berechnet die validen Scores (0-100) für Logic, Creative & Overall.

## 🚀 Nächste Schritte / Offene Aufgaben für dich (Gemini Flash)

1. **Frontend-Anpassung der Matrix:** Die serverseitige Logik für die Scouting-Matrix (der saubere Struktur-Baum mit Kategorien & Scores) liegt jetzt makellos in `dashboardData.scoutingMatrix` bereit. 
2. **app.js überprüfen:** Aktuell lauscht die `app.js` (wahrscheinlich noch von Heinz manuell geschrieben) immer noch auf das alte `scouting_sync`-Event und parst die JSON selbst (inklusive der schlechten Regex/String-Matcher). 
3. **Dein Task:** Überprüfe gemeinsam mit Heinz, ob die `app.js` nun auf die neue, server-generierte Payload (`dashData.scoutingMatrix`) umgeschrieben werden soll, damit das Dashboard die wunderschöne, neue Backend-Kategorisierung (Free, Limit, Premium) korrekt in der UI rendert und keine Strings mehr gehackt werden müssen.

Viel Erfolg, Flash! Übernimm die Kontrolle. ⚡
