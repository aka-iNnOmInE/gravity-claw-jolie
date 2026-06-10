# 🤖 Gravity Claw Agent Context (AGENT.md)

This file provides high-level architectural and operational context for AI agents interacting with the Gravity Claw (Jolie) repository.

## 🪐 Project Overview
Gravity Claw is a resilient userbot framework built with TypeScript, gramJS, and a custom agentic loop. It features a real-time dashboard for monitoring and manual intervention.

## 🏗️ Technical Stack
- **Core**: Node.js (tsx), TypeScript.
- **Telegram**: gramJS (MTProto).
- **Frontend**: Vanilla JS, Socket.io, CSS Grid.
- **Database**: SQLite (Better-SQLite3).

## 🛡️ Governance & Standards
All agents MUST adhere to these established standards:
- **[Sentinel Audit System](save/audit/SENTINEL_AUDIT_SYSTEM.md)**: Audit-First principle. Document every fix with a #SENTINEL ID.
- **[Jolie Development Standard](save/audit/JOLIE_DEVELOPMENT_STANDARD.md)**: Measure progress in KS, KLG, TR, and EK dimensions.
- **[Architect Vision](.agents/skills/architect_vision.md)**: Maintain the 4-layer architecture.
- **System Situational Awareness (V6.5)**: Automated injection of Git status and recent file changes into the prompt for real-time project context.


## 📂 Key Directories
- `src/`: Core logic and managers.
- `public/`: Dashboard frontend.
- `save/audit/`: **Persistant Docs & Manuals** (The Project Codex).
- `.agents/skills/`: Modular AI capabilities.

## 🚀 Common Commands
- `npm run dev`: Start with watcher (excludes save/ and sessions).
- `npm run health`: Run diagnostic suite.

> [!IMPORTANT]
> When editing documentation, ensure links remain functional within the Dashboard's Codex Viewer. Always check `AGENT_STANDING_ORDERS.md` for the latest architecture index.
