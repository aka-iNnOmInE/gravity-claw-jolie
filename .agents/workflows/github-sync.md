---
description: Standardized workflow for secure GitHub synchronization of Project Gravity Claw.
---

# 🚀 Workflow: GitHub Synchronization (/github-sync)

This workflow ensures a professional, secure, and structured synchronization of the project state to GitHub.

## Prerequisites
- Sensitive data (Tokens, Databases, Large Logs) must be listed in `.gitignore`.
- Documentation (`README.md`, `DOCS.md`) must be in English.

## Procedure

### 1. Verification of Exclusion Rules
Confirm that the `.gitignore` follows the "Persistence First" directive:
- Whitelisted: `save/audit/`, `save/model_ratings.json`.
- Excluded: `save/*.sqlite`, `save/*.db`, `save/*.log`, `save/*.mp3`, `save/*.txt`, `.env`.

### 2. Staging and Security Check
// turbo
1. Run `git status` to verify that no sensitive files are accidentally staged.
2. Run `git add .` to inclusion all new documentation and audit logs.

### 3. Professional Commitment
// turbo
1. Commit the changes using a standardized prefix:
   `git commit -m "🚀 Sync: Updated project state, documentation & audit logs"`

### 4. Remote Synchronization
// turbo
1. Push the local state to the GitHub repository:
   `git push`

---
> [!IMPORTANT]
> This workflow prioritizes the "Privacy First" philosophy. Any changes to the `.gitignore` must be audited before execution.
