# ⚙️ Installation Guide

This guide walks you through the detailed setup of Gravity Claw Jolie.

## 📋 Prerequisites

- **Node.js:** Version 18 or higher.
- **Git:** Installed on your system.
- **Telegram Account:** You need an `api_id` and an `api_hash` from [my.telegram.org](https://my.telegram.org).
- **API Keys:** 
  - [OpenRouter](https://openrouter.ai/) (LLMs)
  - [Groq](https://console.groq.com/) (Whisper Transcription)
  - [Tavily](https://tavily.com/) (Web Search)

## 🛠️ Step-by-Step Setup

### 1. Clone the repository
```bash
git clone https://github.com/aka-iNnOmInE/gravity-claw-jolie.git
cd gravity-claw-jolie
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Variables (`.env`)
Copy the example file:
```bash
cp .env.example .env
```
Open the `.env` file and enter your API keys.

### 4. Google Workspace (Optional)
If you want to use Google Calendar/Gmail:
1. Create a project in the [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the Google Calendar API and Gmail API.
3. Create OAuth2 credentials and download `credentials.json`, or enter Client ID/Secret in the `.env` file.

## 🚀 Launching

### Development Mode (with Auto-Reload)
```bash
npm run dev
```

### Production
```bash
npm run build
npm start
```

## 📂 Directory Structure
- `src/`: Source code (TypeScript).
- `save/`: Your private data (logs, database, notes) - **Not uploaded to Git.**
- `docs/`: Manuals and documentation.
