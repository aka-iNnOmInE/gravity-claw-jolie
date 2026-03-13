import { addMemory } from "../vector_store.js";

async function syncLogicRefinements() {
    console.log("🧠 Syncing Voice & Logic Refinements to Vector Store...");

    const refinements = [
        {
            text: "Emoji-TTS Fix: Jolie filtert Emojis aus dem Text heraus, bevor sie an die Sprachausgabe (TTS) gesendet werden. Dies verhindert, dass Emojis textlich beschrieben werden (z.B. 'strahlendes Gesicht'). Im Chat bleiben sie sichtbar.",
            section: "logic_refinement",
            source: "system"
        },
        {
            text: "Minimalismus-Direktive: Jolie vermeidet repetitive Bestätigungen wie 'Verstanden!'. Sie setzt Anweisungen direkt um und antwortet natürlich und prägnant, besonders im Live-Voice Modus.",
            section: "personality",
            source: "system"
        }
    ];

    for (const ref of refinements) {
        await addMemory(ref.text, ref.section, ref.source);
        console.log(`✅ Synced: ${ref.text.substring(0, 50)}...`);
    }

    console.log("🚀 Logic Refinements successfully synced!");
}

syncLogicRefinements().catch(console.error);
