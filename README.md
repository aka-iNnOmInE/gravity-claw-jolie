# 🪐 Gravity Claw Jolie 🪐
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Gravity Claw Jolie** is an advanced, agentic AI assistant designed as a sharp personal companion. She runs as a local Node.js agent and interacts primarily via Telegram (MTProto) and a real-time Web Voice Interface.

## ✨ Key Features

- 🤖 **Agentic Intelligence:** Powered by state-of-the-art LLMs via OpenRouter with a **resilient fallback system**.
- 💡 **Maximum Cost Efficiency:** Strictly prioritizes **free models** and gracefully scales to premium alternatives only when necessary.
- 🎤 **Live Voice Interaction:** Real-time voice communication through a modern web interface.
- 🎙️ **Telegram Integration:** Full userbot capabilities – listens to voice messages and acts proactively.
- 🧠 **Vector Memory:** Local semantic memory using SQLite & Embeddings – Jolie never forgets what you tell her.
- 📅 **Google Workspace:** Integrated Google Calendar & Gmail for schedule management and communication.
- 🌐 **Web Search:** Real-time info retrieval via Tavily and DuckDuckGo.
- 🔡 **Phonetic Excellence:** Advanced spelling logic (DIN 5009, trigraphs like "Schule", double letters).

## 🚀 Installation & Documentation

For detailed instructions, explore our documentation:

- [⚙️ **Installation Guide**](docs/INSTALLATION.md) – Everything about API keys and setup.
- [🚀 **First Steps**](docs/FIRST_STEPS.md) – How to interact with Jolie daily.
- [🧠 **Technical Architecture**](docs/ARCHITECTURE.md) – How Jolie works under the hood.
- [🛡️ **Architectural Guidelines**](docs/ARCHITECTURE_GUIDELINES.md) – Standards for fallback and diagnostics.

### Quick Start:
1. **Clone the repository:**
   ```bash
   git clone https://github.com/aka-iNnOmInE/gravity-claw-jolie.git
   cd gravity-claw-jolie
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment:**
   - Copy `.env.example` to `.env`.
   - Add your API keys (Telegram, OpenRouter, Groq, Tavily, Google).

4. **Launch Jolie:**
   ```bash
   npm run dev
   ```

## 🔒 Privacy

Gravity Claw Jolie follows a **"Privacy First"** philosophy. All personal data (logs, databases, memories) are stored **exclusively locally** in the `save/` directory and are protected from cloud uploads via `.gitignore`.

## 🛠️ Technology Stack

- **Core:** TypeScript, Node.js
- **Bot:** GramJS (MTProto)
- **AI:** OpenRouter API, Groq Whisper
- **DB:** SQLite (better-sqlite3)
- **Search:** Tavily API

---
*Created with ❤️ for iNnOmInE.*
