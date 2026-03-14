# Gravity Claw Architectural Guidelines: Resilient Fallback System (RFS)

This document outlines the core strategy for handling external API dependencies (LLMs, TTS, STT, etc.) to ensure maximum uptime and reliability for Jolie.

## 1. Dynamic Ranking System
- **Configuration**: All external providers must be listed in a central JSON configuration (e.g., `save/models.json`).
- **Priority**: Every provider has a numeric `priority`. Higher numbers are attempted first.
- **Capability Flags**: Providers are tagged with capability flags (e.g., `vision: true`, `tools: true`).

## 2. Smart Selection Logic (`ModelsManager`)
- **Dynamic Retrieval**: The system never hardcodes a provider ID. It always asks the `ModelsManager` for the "best currently available" option matching the task requirements.
- **State Awareness**: The selection logic must know the context (e.g., if an image is present, it *must* select a vision-capable provider).

## 3. Automatic Cooldown & Fallback
- **Failure Tracking**: If a provider returns a retryable error (404, 429, 5xx), it is marked as "failed" in memory.
- **Cool-off Period**: Failed providers are put on a 10-minute "cool-off" to prevent repetitive failures and API spam.
- **Transparent Retry**: The `llm.chat()` function automatically and recursively retries the task with the next best provider until success or exhaustion of the list.

## 4. Standardized Diagnostics (Diagnostic Excellence)
Based on the "Vision Marathon" lessons, we implement a proactive diagnostic standard:

### A. Unified Logging (The "Black Box")
- **chat.log**: Purely for conversation history and user-facing diagnostic codes (E1-E3).
- **diagnostics.log**: (NEW) A technical log for trace points, heartbeats, and API payloads. Every critical stage MUST have a `trace()` call.
- **crash.log**: (NEW) Captures the full stack trace of `uncaughtException` or `unhandledRejection`.

### B. Module-Level Debug Commands
Every complex module (Vision, TTS, Search, Maps) MUST implement a `/debug <module>` command that:
1. Verifies local prerequisites (files, permissions).
2. Tests the API connection (without full LLM reasoning).
3. Returns a "Technical Green Light" to the user.

### C. Standardized Trace Markers
Trace markers must follow the pattern: `[MODULE_Trace_X] Activity...`
Example: `[Vision_Trace_2] Downloading media...`

## 6. Adaptive Language Strategy (ALS)
To ensure a professional onboarding experience and strictly consistent personality:
- **Default Onboarding**: If no language is specified in the User Profile, the system defaults to **English** for the first interaction to ask for the user's preference.
- **Preference Inheritance**: Once a language (e.g., German) is recorded in the User Profile, all subsequent responses MUST strictly adhere to that language.
- **Command Immunity**: Technical commands or tool inputs in other languages (e.g., English `/debug`) must NEVER trigger a language switch in the assistant's response.

## 7. Programming Etiquette & Self-Healing
All core systems must prioritize **System Integrity** and **User Transparency**:
- **Process Guarding**: Never implement a silent lock. A lock must always be verifiable (Is the PID in the lock file actually running?).
- **Self-Healing**: If a stale lock or corrupted resource is detected, the system must attempt an automatic repair/recovery instead of simple termination.
- **Diagnostic Transparency**: Technical states (like the number of active processes) must be exposed via the UI/Status report so the user is never in the dark about the system's "health."
- **Look-Ahead Design**: Don't just solve the "Happy Path." Always account for crashes, restarts, and redundant process states in the initial design.
