# 🤖 Gemini 3.1 Pro High — Autonome Aufgabe: Entity-Wiki Aufbau
**Erstellt:** 2026-05-12 | **Priorität:** HIGH | **Modell:** Gemini 3.1 Pro (High)

---

## 🎯 Deine Aufgabe

Du bist ein autonomer Wissens-Extraktor für das "Gravity Claw" Projekt.
Deine Aufgabe ist es, aus den vorhandenen Community-Daten ein strukturiertes **Entity-Wiki** zu erstellen, das aus drei Teilen besteht:

1. **Personen-Profile** — Vollständige Profile aller Mitglieder der EUC AT Community
2. **Beziehungs-Graph** — Wer hat was von wem gekauft? Wer kennt wen?
3. **Fahrzeug-Historien** — Welches Rad hat welche Person wann gefahren?

---

## 📂 Datenquellen (lies diese in dieser Reihenfolge)

### Quelle 1: Vorhandene Wiki-Dateien (PRIORITÄT: HOCH)
```
Pfad: C:\Users\heinz\Desktop\Gravity Claw\save\wiki\
```
Personen-Dateien die bereits existieren (ergänzen, NICHT überschreiben):
- `Gabriel.md`, `Gabriel_EUC.md`, `Gabriel_XWay.md`, `Gabriels_Wheel.md`
- `Daniel.md`, `Daniel_Pads.md`, `Daniels_Ride.md`
- `Mario.md`, `Mario_Ladegerät.md`, `Mario_Rad.md`
- `Hannes.md`, `Hannes_Order.md`, `Hannes_Shoes.md`
- `Andi.md`, `Andi_Board_Defekt.md`
- `David.md`
- `Nicole.md`
- `HeinzWheel.md`, `Heinz_Farbpraeferenz.md`
- `Hermann_Lindner_v_Innsbruck_S22.md`

### Quelle 2: Große aggregierte Wiki-Artikel (PRIORITÄT: HOCH)
```
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\EUC.md          (35 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\Wheel.md        (10 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\Lynx.md         (35 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\P6.md           (12 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\S22.md          (10 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\Pads.md         (7 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\Sherman_L.md    (8 KB)
C:\Users\heinz\Desktop\Gravity Claw\save\wiki\Ortes_und_POIs.md (84 KB)
```

### Quelle 3: memory.sqlite (PRIORITÄT: MITTEL)
```
C:\Users\heinz\Desktop\Gravity Claw\save\memory.sqlite
```
Abfrage für Personen-Fakten:
```sql
SELECT m.user_name, m.content, m.created_at
FROM memories m
WHERE m.user_name IS NOT NULL
  AND m.content NOT LIKE '%[Media%'
ORDER BY m.user_name, m.created_at;
```

### Quelle 4: group_logs.sqlite (PRIORITÄT: NIEDRIG — nur zur Verifikation)
```
C:\Users\heinz\Desktop\Gravity Claw\save\group_logs.sqlite

SELECT sender_name, sender_id, text, date
FROM group_logs
WHERE chat_id = '-1001323459693'  -- EUC AT Hauptkanal
  AND text != '[Media/Other]'
  AND sender_name IN ('Gabriel','Daniel','Mario','Hannes','Andi','David','Nicole','Alexander','Hermann')
ORDER BY date ASC;
```

---

## 👥 Bekannte Personen & ihre gesicherten Fakten

> ⚠️ **KRITISCH:** Diese Fakten sind verifiziert. Ergänze sie, widersprich ihnen NIEMALS.

### Heinz (der Besitzer/User, Telegram-ID: 6313804379)
- Wohnort: Österreich (Wien-Umgebung)
- **Aktuelles Hauptrad:** Extreme Bull Rocket (von Gabriel gekauft)
- **Früheres Rad:** hatte Houning Fastcharger (von Daniel gekauft)
- Farbpräferenz: dunkle Farben, schwarz
- Rolle: Gründer/Betreiber des Gravity Claw Systems

### Gabriel (Gebrauchtmarkt-Hub)
- **Telegram-Handle:** überprüfen in group_logs
- **Rolle:** Primäre Handelsquelle für Gebraucht-EUCs in der Gruppe
- **Bekannte Transaktionen:**
  - Hat seinen **XWay** verkauft (an wen? → aus Wiki-Dateien extrapolieren)
  - Hat an Heinz den **Extreme Bull Rocket** verkauft
- **Expertise:** testet viele Räder, verkauft sie weiter

### Daniel (aus Haus im Ennstal)
- **Bekannte Transaktionen:**
  - Hat seinen **Houning Fastcharger** an Heinz verkauft
  - Hat viele EUC-Modelle besessen und weiterverkauft
- **Wohnort:** Haus im Ennstal (Steiermark)
- **Expertise:** Breite EUC-Erfahrung, verschiedene Modelle

### Alexander Mayer (EUC-Mitglied Wien)
- **ACHTUNG — Verwechslungsgefahr:** NICHT mit "Alex (Spanien)" verwechseln!
- **Telegram-ID in Logs suchen:** Name "Alexander" oder "Alexander Mayer"
- **Aktuelles Rad:** Sherman L (Veteran/Leaperkim)
- **Wohnort:** Wien

### Alex (Spanien) — SEPARATES PROFIL
- **Telegram-ID:** 8769886256
- **Relation zu Heinz:** enge Freundin, kommuniziert auf Spanisch
- **KEINE EUC-relevanten Fakten** — dieses Profil ist rein persönlich
- → Erstelle `save/wiki/Alex_Spanien.md` mit klarer Trennung

### Mario
- **Wiki:** `Mario.md`, `Mario_Rad.md`, `Mario_Ladegerät.md`
- Aus vorhandenen Wiki-Dateien Profil konsolidieren

### Hannes
- **Wiki:** `Hannes.md`, `Hannes_Order.md`, `Hannes_Shoes.md`
- Aus vorhandenen Wiki-Dateien Profil konsolidieren

---

## 📋 Output-Format: Personen-Profile

Für jede Person erstelle/aktualisiere die Datei `save/wiki/PERSON_entity.md`:

```markdown
# 👤 Entity-Profil: [Name]
**Typ:** Person | **Erstellt:** [Datum] | **Vertrauensstufe:** ⭐⭐⭐ (3=verifiziert, 2=plausibel, 1=unsicher)

## Identifikation
- **Voller Name:** [Name]
- **Telegram-ID:** [ID falls bekannt]
- **Telegram-Handle:** [@handle falls bekannt]
- **Wohnort:** [Ort]
- **Rolle in Community:** [Anfänger / Erfahren / Experte / Händler / Hub]

## Fahrzeug-Historie (chronologisch)
| Zeitraum | Fahrzeug | Status | Quelle |
|----------|----------|--------|--------|
| 2024-xx | [Modell] | Besessen → Verkauft an [Person] | [Wiki-Datei] |
| 2025-xx | [Modell] | Aktuell | [Wiki-Datei] |

## Bekannte Transaktionen
- **Gekauft von:** [Person/Händler] — [Produkt] — [ca. Datum]
- **Verkauft an:** [Person] — [Produkt] — [ca. Datum]

## Expertise & Interessen
- [Thema]: [Beschreibung]

## Beziehungen
- **Kennt gut:** [Personen-Liste]
- **Handelspartner:** [Personen-Liste]

## Quellen
- [Dateiname.md] — [kurze Beschreibung des Inhalts]
```

---

## 📋 Output-Format: Beziehungs-Graph

Erstelle `save/wiki/COMMUNITY_relationship_graph.md`:

```markdown
# 🕸️ EUC AT Community — Beziehungs-Graph
**Erstellt:** [Datum] | **Typ:** Handels- und Sozialgraph

## Transaktions-Netzwerk (Wer kauft/verkauft von wem?)
```
Gabriel ──[Rocket]──→ Heinz
Gabriel ──[XWay]───→ ?
Daniel ──[HouningCharger]──→ Heinz
```

## Stammtisch-Gruppen (wer trifft sich regelmäßig?)
[Aus POI/Orte-Dateien extrapolieren]

## Expertise-Verteilung
| Person | Stärke | Thema |
|--------|--------|-------|
| Gabriel | ⭐⭐⭐⭐⭐ | Gebrauchtmarkt, Tests |
| Daniel | ⭐⭐⭐⭐ | Hardware, Diverse Modelle |
| [...]  | [...] | [...] |
```

---

## 🚨 Kritische Regeln

### 1. Nimmer überschreiben — immer ergänzen
```
❌ FALSCH: Datei löschen und neu erstellen
✅ RICHTIG: fs.appendFileSync() oder gezieltes Hinzufügen neuer Sektionen
```

### 2. Vertrauensstufen vergeben
- ⭐⭐⭐ = Mehrfach bestätigt (z.B. direkte Aussage + Wiki-Eintrag)
- ⭐⭐ = Einmal erwähnt, plausibel
- ⭐ = Inferenz/Schlussfolgerung, nicht direkt belegt

### 3. Identitäts-Trennregeln (ABSOLUT)
```
Alex (Spanien, ID 8769886256) ≠ Alexander Mayer (Wien, Sherman L)
```
Niemals EUC-Fakten von Alexander Mayer in das Alex-Spanien-Profil schreiben.

### 4. Keine Erfindungen
Wenn eine Information unklar ist → Vertrauensstufe ⭐ + Fragezeichen in der Quelle.
Niemals "halluzinieren" oder aus dem Kontext schlussfolgern ohne klare Quellenangabe.

### 5. Datum-Konventionen
Alle Datumsangaben im Format: `YYYY-MM` (wenn nur Monat bekannt) oder `YYYY` (wenn nur Jahr bekannt).

---

## 🔄 Arbeitsablauf (Batch-Prozess)

```
Schritt 1: Lies alle existierenden Personen-Wiki-Dateien
Schritt 2: Lies die großen aggregierten Artikel (EUC.md, Wheel.md etc.)
Schritt 3: Queries auf memory.sqlite
Schritt 4: Erstelle/Aktualisiere PERSON_entity.md für jede bekannte Person
Schritt 5: Erstelle COMMUNITY_relationship_graph.md
Schritt 6: Erstelle COMMUNITY_transaction_log.md (alle Transaktionen in chronologischer Reihenfolge)
Schritt 7: Führe npx tsx scripts/generate_wiki_index.ts aus, um INDEX.md zu aktualisieren
```

---

## ✅ Erfolgs-Kriterien

Deine Aufgabe gilt als abgeschlossen wenn:
- [ ] Für jede bekannte Person existiert eine `PERSON_entity.md`
- [ ] `COMMUNITY_relationship_graph.md` existiert
- [ ] `COMMUNITY_transaction_log.md` existiert
- [ ] Kein Profil enthält widersprüchliche Fakten
- [ ] Alex (Spanien) und Alexander Mayer haben strikt getrennte Profile
- [ ] `INDEX.md` und `TOC.md` wurden aktualisiert (via Script)

---

## 💬 Anmerkungen vom Projektleiter (Heinz)

> "Gabriel ist derjenige, der die meisten Einräder kauft, testet und dann wieder weiterverkauft. Wie sich herausgestellt hat, haben einige in der Gruppe Wheels von ihm gekauft als wir uns noch nicht so gut gekannt haben."
>
> "Daniel aus Haus im Ennstal hat auch schon sehr viele Modelle besessen und wieder verkauft. Ich habe von Daniel meinen Houning Fastcharger gekauft."
>
> "Ich habe mein Extreme Bull Rocket von Gabriel gekauft."

Diese Informationen sind als verifiziert (⭐⭐⭐) zu behandeln.

---

*Ende der Anleitung. Beginne mit Schritt 1 des Arbeitsablaufs.*
