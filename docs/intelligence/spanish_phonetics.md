# 📖 Spanish Phonetic Reference (IPA)

This document establishes the official International Phonetic Alphabet (IPA) standards for the Spanish language (`es-ES`) used by Project Gravity Claw to refine Jolie's pronunciation.

## ⚓ The Pillars of Spanish Phonation

| Letter | Phoneme (IPA) | Context | Jolie's Phonetic Correction |
| :--- | :--- | :--- | :--- |
| **y** | `/i/` | Conjunction (And) | `i` |
| **y / ll** | `/ʝ/` | Word start / between vowels | `j` (soft) |
| **b / v** | `/b/` | Always same sound | `b` |
| **ñ** | `/ɲ/` | Nasal | `nj` |
| **r** | `/r/` | Initial / `rr` (Trill) | `rr` |
| **z / c** | `/θ/` | Before `e, i` | `th` (Castilian) |
| **j / g** | `/x/` | Deep friction | `ch` (Ach-Laut) |

## 🛠️ Implementation Strategy

Since the underlying Edge TTS engine sometimes misinterprets standard text in a mixed-language environment (German/Spanish), we apply **Phonetic Bridge Normalization**.

### 1. Conjunction Correction
- **Source**: `Y tú?`
- **Native IPA**: `/i ˈtu/`
- **Jolie Bridge**: `I tú?`

### 2. The "V" Fallacy
- **Standard**: `Valencia`, `Vino`
- **Logic**: There is no "v" (fricative) sound in Spanish. It is always a bilabial stop `/b/`.
- **Jolie Bridge**: `Balencia`, `Bino` (Prevents the engine from using the German "f/v" sound).

### 3. The Trill (R)
- **Standard**: `Roger`, `Radio`
- **Native IPA**: `/r/`
- **Jolie Bridge**: `Rroger`, `Rradio` (Helps the neural voice identify the initial roll).

## 🛡️ Governance
These rules are applied automatically in `src/llm.ts` to ensuring Alex (`8769886256`) receives authentic pronunciation without requiring the user to type phonetically.
