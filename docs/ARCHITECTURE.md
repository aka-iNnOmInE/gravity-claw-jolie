# 🧠 Technische Architektur: So denkt Jolie

In diesem Dokument erfährst du, wie Jolie "unter der Haube" funktioniert. Perfekt für das Verständnis von "Vibe Coding" – damit du weißt, welche Knöpfe wir drücken, wenn wir neue Features bauen.

## 🏗️ Das Drei-Säulen-Modell

Jolie besteht aus drei Hauptkomponenten, die nahtlos zusammenarbeiten:

### 1. Die Stimme & Ohren (Frontend/Live-Voice)
- **Web-Interface (`src/web-server.ts`):** Stellt einen Express-Server bereit, der über **WebSockets (Socket.io)** eine permanente Datenautobahn zu deinem Browser offen hält.
- **Echtzeit-Audio:** Dein Browser nimmt Audio via `navigator.mediaDevices` auf und schickt es als Stream direkt an Jolies Server.
- **Transkription (`src/llm.ts`):** Nutzt **Groq Whisper**, um das Audio in Millisekunden in Text zu verwandeln.
- **Sprachausgabe (TTS):** Jolie nutzt die `edge-tts` Engine, um Textantworten in eine natürliche MP3-Stimme umzuwandeln, die sofort im Browser abgespielt wird.

### 2. Das Gehirn (LLM & Logic)
- **Agenten-Loop (`src/agent.ts`):** Das ist Jolies Bewusstsein. Hier werden deine Anfragen verarbeitet.
- **Modell-Management (`src/models_manager.ts`):** Hier liegt das "Sparschwein". Jolie prüft, welche kostenlosen Modelle (via OpenRouter) gerade verfügbar sind.
- **System-Prompt (`src/prompt.ts`):** Die "Regeln des Hauses". Hier haben wir z.B. die Buchstabieregeln und die Kosteneffizienz-Direktive festgeschrieben.

### 3. Das Gedächtnis (Memory & Database)
- **Vektor-Datenbank (`src/vector_store.ts`):** Jolie nutzt **SQLite** zusammen mit "Embeddings" (Zahlenreihen, die die Bedeutung von Text darstellen).
- **Semantische Suche:** Wenn du von "Tom" sprichst, sucht Jolie nicht nach dem Wort "Tom", sondern nach der *Bedeutung* in ihrer Datenbank, um den Kontext zu finden.
- **Text-Memory (`save/memory.md`):** Ein für Menschen lesbares Backup ihrer wichtigsten Erkenntnisse.

## 🛠️ Der Werkzeugkasten (Tools)

Jolie ist kein reiner Chatbot, sondern ein **Agent**. Das heißt, sie kann *handeln*. Ihre Hände sind der Ordner `src/tools/`:
- **Web-Suche:** Nutzt Tavily, um das Internet zu "lesen".
- **Google Workspace:** Kann deinen Kalender einsehen und E-Mails schreiben.
- **Telegram:** Kann Nachrichten in Gruppen lesen und verarbeiten.

## 🔄 Der Workflow einer Nachricht

1. **Input:** Du schickst eine Sprachnachricht via Telegram oder sprichst im Web-Interface.
2. **Hören:** Groq wandelt Audio in Text um.
3. **Nachdenken:** Das LLM (z.B. Claude oder Llama) analysiert den Text.
4. **Handeln:** Wenn nötig, ruft Jolie ein **Tool** auf (z.B. "Kalender prüfen").
5. **Antwort:** Das LLM bekommt das Tool-Ergebnis und formuliert eine Antwort.
6. **Sprechen:** Die Antwort wird in Audio umgewandelt und an dich zurückgeschickt.

---
*Vibe Coding Tipp:* Du musst nicht jede Zeile Code verstehen. Wenn du Jolie etwas beibringst, änderst du oft nur den **System-Prompt** oder die **Tools**. Der Rest der Architektur sorgt dafür, dass Jolie diese neuen Fähigkeiten sofort "fühlen" und nutzen kann. 🦾🚀✨
