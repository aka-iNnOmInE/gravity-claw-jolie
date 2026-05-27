import { addMemory } from "../src/vector_store.js";

async function reinsert() {
    try {
        await addMemory("Andi empfiehlt für Personen mit 100kg ein stärkeres EUC wie V10, V12, KS16X oder Tesla", "user_fact", "chat");
        console.log("Fakt wurde wieder eingefügt!");
    } catch (e) {
        console.error("Fehler:", e);
    }
}
reinsert();
