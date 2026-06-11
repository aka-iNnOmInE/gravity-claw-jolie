# 🧠 Technical Architecture: How Jolie Thinks

This document explains "under the hood" how Jolie works. Perfect for understanding "Vibe Coding" – so you know which gears we're turning when we build new features.

## 🏗️ The Three-Pillar Model

Jolie consists of three main components that work together seamlessly:

### 1. The Voice & Ears (Frontend / Live-Voice)
- **Web Interface (`src/web-server.ts`):** Provides an Express server that maintains a permanent data highway to your browser via **WebSockets (Socket.io)**.
- **Real-time Audio:** Your browser records audio via `navigator.mediaDevices` and sends it as a stream directly to Jolie's server.
- **Transcription (`src/llm.ts`):** Uses **Groq Whisper** to transform audio into text in milliseconds.
- **Speech Synthesis (TTS):** Jolie uses the `edge-tts` engine to convert text responses into a natural MP3 voice, which is played instantly in your browser.

### 2. The Brain (LLM & Logic)
- **Agent Loop (`src/agent.ts`):** This is Jolie's consciousness. Your requests are processed here.
- **Model Management (`src/models_manager.ts`):** This is the "Piggy Bank." Jolie checks which free models (via OpenRouter) are currently available.
- **System Prompt (`src/prompt.ts`):** The "House Rules." This is where we defined the spelling rules and the cost-efficiency directive.

### 3. The Memory (Memory & Database)
- **Vector Database (`src/vector_store.ts`):** Jolie uses **SQLite** combined with "embeddings" (numerical representations of text meaning).
- **Semantic Search:** When you mention "Tom," Jolie doesn't just search for the word "Tom," but searches for the *meaning* in her database to find the relevant context.
- **Text Memory (`save/memory.md`):** A human-readable backup of her most important insights.

## 🛠️ The Toolkit (Tools)

Jolie is not just a chatbot; she is an **Agent**. This means she can *act*. Her hands reside in the `src/tools/` folder:
- **Web Search:** Uses Tavily to "read" the internet.
- **Google Workspace:** Can view your calendar and write emails.
- **Telegram:** Can read and process messages in groups.

## 🔄 The Workflow of a Message

1. **Input:** You send a voice message via Telegram or speak into the web interface.
2. **Hearing:** Groq converts audio to text.
3. **Thinking:** The LLM (e.g., Claude or Llama) analyzes the text.
4. **Action:** If necessary, Jolie calls a **tool** (e.g., "check calendar").
5. **Response:** The LLM receives the tool result and formulates an answer.
6. **Speaking:** The answer is converted to audio and sent back to you.

---
*Vibe Coding Tip:* You don't have to understand every line of code. When you teach Jolie something new, you often only change the **System Prompt** or the **Tools**. The rest of the architecture ensures that Jolie can immediately "feel" and use these new capabilities. 🦾🚀✨
