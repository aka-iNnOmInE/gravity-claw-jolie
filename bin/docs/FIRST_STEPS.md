# 🚀 First Steps with Jolie

Welcome to Gravity Claw Jolie! Here’s how to make the most of your new AI assistant.

## 🗣️ Communication

### Telegram Bot
Jolie runs as a "Userbot." This means she uses your (or a second) Telegram account.
- **Voice Messages:** Simply send Jolie a voice message. She transcribes it and responds proactively.
- **Text:** You can chat with her normally using text.
- **Groups:** Jolie can summarize group chats if you ask her to.

### Web Interface (Live Voice)
For real-time conversations, open the web interface (default: `http://localhost:3000`).
- Click the microphone icon to listen to Jolie "live" and speak with her.

## 🧠 Memory
Jolie never forgets anything you tell her in the context of "Remember that..." or "Did you know...".
- She stores important facts in a local SQLite database.
- You can ask her anytime: *"What do you know about [topic]?"*

## 🔡 Spelling & Phonetics
If Jolie doesn't understand a word, you can spell it out for her. she uses a very flexible logic:
- **Examples:** *"Schule Ida Ludwig..."* results in **Schild...**
- **Special Rules:** 
  - "Schule" at the beginning of a word = **sch**
  - "Double [Letter]" = double occurrence (e.g., Double-P)
  - "Österreich" (Austria) = **Ö**

## 💡 Cost Efficiency
Jolie is designed to save you money.
- She defaults to free models via OpenRouter.
- She only switches to premium models if a model fails or a complex task arises.

## 📅 Tools & Features
Ask Jolie about your calendar or have her write emails:
- *"What's on my calendar today?"*
- *"Write an email to [Name] and tell them..."*
- *"Search the web for the latest EUC models."*
