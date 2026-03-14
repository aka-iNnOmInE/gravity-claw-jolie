# 🪐 Gravity Claw Jolie 🪐
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Gravity Claw Jolie** ist eine fortschrittliche, agentische KI-Assistentin, die speziell als persönlicher Begleiter konzipiert wurde. Sie läuft als lokaler Node.js-Agent und interagiert primär über Telegram (MTProto) und ein Echtzeit-Web-Voice-Interface.

## ✨ Hauptmerkmale

- 🤖 **Agentische Intelligenz:** Nutzt modernste LLMs via OpenRouter mit einem **intelligenten Fallback-System**.
- 💡 **Maximale Kosteneffizienz:** Priorisiert konsequent **kostenfreie Modelle** und schaltet nur bei Bedarf auf die günstigsten, aber stabilsten Alternativen um.
- 🎤 **Live Voice Interaction:** Echtzeit-Sprachkommunikation über das Web-Interface.
- 🎙️ **Telegram Integration:** Voller Zugriff als Userbot – hört auf Sprachnachrichten und reagiert proaktiv.
- 🧠 **Vektor-Gedächtnis:** Lokales, semantisches Gedächtnis via SQLite & Embeddings – Jolie vergisst nichts, was ihr Nutzer ihr erzählt.
- 📅 **Google Workspace:** Integration von Google Kalender & Gmail zur Terminverwaltung und Kommunikation.
- 🌐 **Websuche:** Echtzeit-Informationsbeschaffung über Tavily und DuckDuckGo.
- 🔡 **Phonetik-Genie:** Beherrscht komplexe Buchstabier-Logik (DIN 5009, Trigraphe wie "Schule", Doppelbuchstaben).

## 🚀 Installation & Dokumentation

Für eine detaillierte Anleitung schau dir unsere Dokumentation an:

- [⚙️ **Installations-Leitfaden**](docs/INSTALLATION.md) – Alles über API-Keys und Setup.
- [🚀 **Erste Schritte**](docs/FIRST_STEPS.md) – Wie du Jolie im Alltag nutzt.
- [🧠 **Technik-Übersicht**](docs/ARCHITECTURE.md) – Wie Jolie unter der Haube funktioniert.

### Schnellanleitung:
1. **Repository klonen:**
   ```bash
   git clone https://github.com/aka-iNnOmInE/gravity-claw-jolie.git
   cd gravity-claw-jolie
   ```

2. **Abhängigkeiten installieren:**
   ```bash
   npm install
   ```

3. **Umgebung konfigurieren:**
   - Kopiere `.env.example` nach `.env`.
   - Ergänze deine API-Keys (Telegram, OpenRouter, Groq, Tavily, Google).

4. **Projekt starten:**
   ```bash
   npm run dev
   ```

## 🔒 Datenschutz

Gravity Claw Jolie folgt der Philosophie **"Redundanz & Privatsphäre"**. Alle persönlichen Daten (Logs, Datenbanken, Notizen) werden **ausschließlich lokal** im Ordner `save/` gespeichert und sind über die `.gitignore` vor dem Hochladen in die Cloud geschützt.

## 🛠️ Technologie-Stack

- **Core:** TypeScript, Node.js
- **Bot:** GramJS (MTProto)
- **AI:** OpenRouter API, Groq Whisper
- **DB:** SQLite (better-sqlite3)
- **Search:** Tavily API

---
*Created with ❤️ for iNnOmInE.*
