# ⚙️ Installation Guide

Dieser Guide führt dich durch die detaillierte Einrichtung von Gravity Claw Jolie.

## 📋 Voraussetzungen

- **Node.js:** Version 18 oder höher.
- **Git:** Installiert auf deinem System.
- **Telegram Account:** Du benötigst eine `api_id` und einen `api_hash` von [my.telegram.org](https://my.telegram.org).
- **API-Schlüssel:** 
  - [OpenRouter](https://openrouter.ai/) (LLMs)
  - [Groq](https://console.groq.com/) (Whisper Transkription)
  - [Tavily](https://tavily.com/) (Websuche)

## 🛠️ Schritt-für-Schritt Einrichtung

### 1. Repository klonen
```bash
git clone https://github.com/aka-iNnOmInE/gravity-claw-jolie.git
cd gravity-claw-jolie
```

### 2. Abhängigkeiten installieren
```bash
npm install
```

### 3. Umgebungsvariablen (`.env`)
Kopiere die Beispieldatei:
```bash
cp .env.example .env
```
Öffne die `.env` Datei und trage deine API-Keys ein.

### 4. Google Workspace (Optional)
Wenn du Google Kalender/Gmail nutzen möchtest:
1. Erstelle ein Projekt in der [Google Cloud Console](https://console.cloud.google.com/).
2. Aktiviere die Google Calendar API und Gmail API.
3. Erstelle OAuth2-Credentials und lade die `credentials.json` herunter oder trage Client ID/Secret in die `.env` ein.

## 🚀 Starten

### Entwicklungsmodus (mit Auto-Reload)
```bash
npm run dev
```

### Produktion
```bash
npm run build
npm start
```

## 📂 Ordnerstruktur
- `src/`: Der Quellcode (TypeScript).
- `save/`: Deine privaten Daten (Logs, Datenbank, Notizen) - **Wird nicht auf Git hochgeladen.**
- `docs/`: Handbücher und Dokumentation.
