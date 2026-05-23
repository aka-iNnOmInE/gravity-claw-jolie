
import { chat } from "../src/llm.js";
import { getChatLoggerDB } from "../src/chat_logger.js";

const TEST_MODELS = [
    "google/gemini-2.0-flash-001",
    "nousresearch/hermes-3-llama-3.1-405b:free",
    "deepseek/deepseek-chat:free"
];

const PROMPT = `Du bist ein präzises Fakten-Extraktions-Modul für eine EUC-Community.
Deine Aufgabe: Extrahiere Fakten und ordne sie permanent Personen und Objekten zu.

EXTRAKTIONS-REGELN:
1. IDENTITÄT (UID): Nutze die [UID:...] aus dem Transkript als "person_id". Der Name in [brackets] ist der "person"-Name.
2. ATTRIBUTIERUNG (WICHTIG): Schreibe den Fakt im "text"-Feld im Format: "Laut [person] [Aussage/Fakt]". Beispiel: "Laut Heinz hat das Master Pro eine 3600Wh Batterie."
3. OBJEKTE (@Tag): Identifiziere das Hauptobjekt (Wheel-Modell, Pad-Marke etc.) und erstelle ein "object_tag" (z.B. "@Inmotion-V11", "@Begode-Master").
4. KATEGORIEN: 'hardware', 'law', 'poi', 'event', 'person'.

Antworte AUSSCHLIESSLICH im JSON-Format: {"facts": [{"person_id": 0, "person": "...", "text": "...", "object_tag": "@...", "category": "..."}]}`;

async function runTest() {
    const db = getChatLoggerDB();
    const messages = db.prepare("SELECT user_id, user_name, text FROM group_logs WHERE chat_id = '-1001902304481' LIMIT 30").all();
    
    const transcript = messages.map(m => `[UID:${m.user_id}] [${m.user_name}]: ${m.text}`).join("\n");
    
    console.log("\n🧪 Starting Model Comparison Test...\n");
    console.log("--- Transcript Snippet ---\n" + transcript.slice(0, 300) + "...\n");

    for (const model of TEST_MODELS) {
        console.log(`\n🤖 Testing Model: ${model}...`);
        try {
            const start = Date.now();
            const response = await chat(
                [{ role: "user", content: `Analysiere dieses Chat-Transkript:\n\n${transcript}` }],
                PROMPT,
                [],
                model
            );
            const duration = Date.now() - start;
            
            const text = response.content.filter(b => b.type === "text").map(b => (b as any).text).join("");
            console.log(`   ⏱️ Time: ${duration}ms`);
            console.log(`   📝 Response Preview: ${text.slice(0, 200)}...`);
            
            // Validate JSON
            try {
                const jsonStart = text.indexOf("{");
                const jsonEnd = text.lastIndexOf("}");
                const parsed = JSON.parse(text.substring(jsonStart, jsonEnd + 1));
                console.log(`   ✅ Valid JSON! Facts extracted: ${parsed.facts?.length || 0}`);
            } catch (e) {
                console.log(`   ❌ JSON Parse Error!`);
            }
        } catch (err: any) {
            console.log(`   ❌ Model Error: ${err.message}`);
        }
    }
}

runTest().catch(console.error);
