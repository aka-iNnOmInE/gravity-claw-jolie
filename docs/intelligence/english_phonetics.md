# Linguistic Reference: English IPA Phonetics

Common English terms used in the project and their International Phonetic Alphabet (IPA) representations for high-fidelity speech synthesis.

| Word | IPA Representation | Phonetic Proxy (DE) |
| :--- | :--- | :--- |
| **Sidecar** | `/ˈsaɪdkɑːr/` | `Said-Kar` |
| **Groq** | `/ɡrɒk/` | `Grok` |
| **Whisper** | `/ˈwɪspər/` | `Wis-per` |
| **Newsletter** | `/ˈnjuːzˌlɛtər/` | `Njus-Let-ter` |
| **Dashboard** | `/ˈdæʃbɔːrd/` | `Desch-Bord` |
| **Credits** | `/ˈkrɛdɪts/` | `Kred-its` |
| **Session** | `/ˈsɛʃən/` | `Sesch-un` |
| **Bot** | `/bɒt/` | `Bott` |
| **Agent** | `/ˈeɪdʒənt/` | `Eyd-schent` |

## Usage
These mappings guide the `normalizeTextForSpeech` function in `src/llm.ts` to ensure technical terms aren't "Germanized" by the TTS engine.
