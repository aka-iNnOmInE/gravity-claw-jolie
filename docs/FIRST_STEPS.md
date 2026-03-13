# 🚀 Erste Schritte mit Jolie

Willkommen bei Gravity Claw Jolie! Hier erfährst du, wie du deine neue KI-Assistentin am besten nutzt.

## 🗣️ Kommunikation

### Telegram Bot
Jolie läuft als "Userbot". Das bedeutet, sie nutzt deinen (oder einen zweiten) Telegram-Account.
- **Sprachnachrichten:** Schicke Jolie einfach eine Sprachnachricht. Sie transkribiert diese und antwortet proaktiv.
- **Text:** Du kannst auch ganz normal mit ihr chatten.
- **Gruppen:** Jolie kann Gruppenchats zusammenfassen, wenn du sie dazu aufforderst.

### Web-Interface (Live Voice)
Für Echtzeit-Gespräche öffne das Web-Interface (standardmäßig auf `http://localhost:3000`).
- Klicke auf das Mikrofon-Icon, um Jolie "live" zuzuhören und mit ihr zu sprechen.

## 🧠 Das Gedächtnis
Jolie vergisst nichts, was du ihr im Kontext von "Merke dir..." oder "Wusstest du schon..." erzählst.
- Sie speichert wichtige Fakten in einer lokalen SQLite-Datenbank.
- Du kannst sie jederzeit fragen: *"Was weißt du über [Thema]?"*

## 🔡 Buchstabieren
Wenn Jolie ein Wort nicht versteht, kannst du es ihr buchstabieren. Sie nutzt eine sehr flexible Logik:
- **Beispiele:** *"Schule Ida Ludwig..."* ergibt **Schild...**
- **Spezialregeln:** 
  - "Schule" am Wortanfang = **sch**
  - "Doppel [Buchstabe]" = doppeltes Vorkommen (z.B. Doppel-P)
  - "Österreich" = **Ö**

## 💡 Kosteneffizienz
Jolie ist darauf getrimmt, dein Geld zu sparen.
- Sie nutzt standardmäßig kostenlose Modelle via OpenRouter.
- Nur wenn ein Modell ausfällt oder eine komplexe Aufgabe ansteht, schaltet sie auf kostengünstige Profi-Modelle um.

## 📅 Tools & Funktionen
Frage Jolie nach deinem Kalender oder lass sie E-Mails schreiben:
- *"Was steht heute in meinem Kalender?"*
- *"Schreib eine Mail an [Name] und sag ihm..."*
- *"Such im Internet nach den neuesten EUC-Modellen."*
