# 🪐 Project Gravity Claw (Jolie) - Documentation

Welcome to the official documentation of **Gravity Claw** (Codename: **Jolie**). This project is a highly autonomous, proactive AI agent hub based on state-of-the-art LLM technology, Telegram MTProto, and a specialized sidecar system.

---

## 📖 Table of Contents
1. [Overview](#-overview)
2. [Core Features](#-core-features)
3. [Architecture & Technology](#-architecture--technology)
4. [Model Economy (Scouting)](#-model-economy-scouting)
5. [Installation & Setup](#-installation--setup)
6. [Governance & Audit](#-governance--audit)

---

## 🪐 Overview
**Gravity Claw** is not just another chatbot. It is a **"Shared Surface"** – an interactive workspace where humans and AI work together in synergy.

Jolie acts proactively:
- She uses idle times for self-optimization (**Model Scouting**).
- She monitors Telegram channels and creates structured **newsletters**.
- She provides a real-time dashboard with a **Glassmorphism design**.

---

## ✨ Core Features

| Feature | Description | Status |
| :--- | :--- | :--- |
| **Multi-Modality** | Processing of text, images, and voice messages (Whisper). | ✅ Active |
| **Model Scouting** | Autonomous evaluation of free models during idle periods. | ✅ Active |
| **Live Dashboard** | Real-time web interface with performance metrics. | ✅ Active |
| **Newsletter** | Daily summary of Telegram groups (06:30 AM). | ✅ Active |
| **Voice Interaction** | Natural text-to-speech (TTS) and transcription. | ✅ Active |
| **Location Intelligence** | Search for places and branches via Google Maps API. | ✅ Active |

---

## 🏗️ Architecture & Technology

Gravity Claw is modularly designed to ensure maximum stability and extensibility.

### 1. Node.js Core (Orchestrator)
The heart manages the message flow, the agent logic, and the interface to the web server.
- **Library**: `GramJS` (MTProto) for full access to Telegram functions.
- **Intelligence**: Native integration of `Google Gemini` and `OpenRouter` fallbacks.

### 2. Python Sidecar (VoIP)
A separate Python process is used for specialized tasks like **live calls**.
- **Telethon**: Handles binary audio processing, which is difficult to implement in JS.

### 3. Vector Memory
A persistent long-term memory (SQLite/Vector) ensures that Jolie remembers past conversations and user preferences.

---

## 📡 Model Economy (Scouting)
A unique feature is the **autonomous scouting system**.

Jolie regularly tests various AI models in three disciplines during idle times:
1.  **Logic**: Solving technical and logical problems.
2.  **Summarization**: Efficient summarization of texts.
3.  **Creative**: Text variance and style.

The result flows directly into the model selection: Jolie automatically selects the model that currently offers the best price-performance ratio (rating) for the respective task.

---

## 🛠️ Installation & Setup

### Prerequisites
- Node.js (v20+)
- Python (v3.10+) for VoIP support
- Telegram API ID & Hash

### Configuration
All important settings are located in `config.ts` or controlled via `.env` variables.
- `ALLOWED_USER_IDS`: Who is allowed to interact with Jolie?
- `BUDGET_LIMITS`: Maximum costs per day/month.

### Start
```bash
npm install
npm run dev
```

---

## 🛡️ Governance & Audit
Transparency is a core value of Gravity Claw. Every decision of the AI is logged:
- **`save/audit/communication_journal.md`**: The complete project journal.
- **`save/audit/lessons_learned.md`**: Archive for project-related insights (RCA).
- **Price-Guard**: Prevents uncontrolled costs through automatic stops if limits are exceeded.

---

> [!TIP]
> **Developer Tip:** New capabilities can be easily added via the `Skill` system in `.agents/skills/`.

**Gravity Claw - The show must go on.**
