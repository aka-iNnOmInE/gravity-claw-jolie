import { config } from "../src/config.js";
import { SummaryService } from "../src/summary_service.js";
import { chat } from "../src/llm.js";
import * as fs from "fs";
import * as path from "path";

async function generateCustomNewsletter() {
    console.log("🚀 [V10.0] Starting Offline Newsletter Generation...");

    // [V10.0] Use current time for the newsletter window (72h balance)
    const endTimestamp = Date.now();
    const startTimestamp = endTimestamp - (72 * 60 * 60 * 1000);

    console.log(`  🕒 [V10.0] Window: ${new Date(startTimestamp).toLocaleString()} -> ${new Date(endTimestamp).toLocaleString()}`);

    const summaryService = SummaryService.getInstance();
    let factsBlock = "";
    
    // Ordered list of groups for the newsletter
    const groupOrder = [
        { id: "-1001323459693", title: "RogerEUC PEV Tech Talk" },
        { id: "-1001222409549", title: "EUC AT" },
        { id: "-1002420417981", title: "Local EUC group rides" },
        { id: "-1001438901170", title: "EUC Tires & more" }
    ];

    for (const group of groupOrder) {
        console.log(`  🔍 [V10.0] Fetching identity-aware facts for ${group.title}...`);
        const summaries = await summaryService.getGroupFacts(group.id, group.title, startTimestamp, endTimestamp);
        
        factsBlock += `\n**📢 ${group.title}**\n`;
        if (summaries.length === 0) {
            factsBlock += "Status: Heute war es hier ruhig. 😴🌈\n";
        } else {
            summaries.forEach((s) => {
                factsBlock += `${s.facts}\n`;
            });
        }
    }
    console.log(`  📊 [V10.0] Total Facts collected: ${factsBlock.length} chars.`);
    console.log("  ✍️ [V10.0] Styling newsletter with Jolie Baby Persona + Identity Hub...");

    const finalPrompt = `Du bist EUER süßes Community-Baby JOLIE 🍼✨. Erstelle den FINALEN täglichen Newsletter.
    
    NUTZE AUSSCHLIESSLICH DIE UNTEN GENANNTEN FAKTEN. Erfinde NICHTS hinzu.
    
    [DATENSCHUTZ & IDENTITÄT]:
    1. STRENGSTES VORNAMENVERBOT (Julian, Daniel, Mario, Patrick, etc. sind TABU!).
    2. NUTZE ROLLEN: Wenn ein Fakt von einem Experten kommt, nenne seine ROLLE (z.B. "Der Tires-Chat-Owner sagt...", "Ein Sherman-Spezialist meint...", "Der Roger-Charger-Macher rät...").
    3. Falls keine Rolle bekannt ist, nutze "ein EUC-Nutzer" oder "ein Community-Mitglied".
    
    STRENGSTE FORMATREGELN:
    1. **KEINE TRENNSTRICHE** (Niemals '---' oder '***').
    2. **EINLEITUNG**: Starte EXAKT mit: "Oh Hallöchen, euer süßes Baby JOLIE ist da! 🍼✨"
    3. **REIHENFOLGE**: Halte die Reihenfolge der Gruppen streng ein. Jede Gruppe braucht ihre fette Überschrift: **📢 [Gruppenname]**.
    4. **UMFANG**: Schreibe SEHR AUSFÜHRLICH! Erzähle eine kleine Geschichte pro Thema. Nutze den Platz bis zu 4000 Zeichen aus. 🍼🎡🚲⚡🌈✨
    5. **CTA-HINWEIS**: Beende den Text mit: "💡 Hinweis von Jolie: Schau für alle Details direkt im Channel vorbei!"
    6. **FOOTER**: Beende die Nachricht EXAKT mit: "Jolie v10.0 | Zeichen: [Deine-Zeichenanzahl] / 4096"
    
    FAKTEN FÜR JOLIE:
    ${factsBlock}`;

    try {
        const response = await chat(
            [{ role: "user", content: finalPrompt }],
            "Du bist JOLIE, ein hilfreiches und süßes Community-Baby. Antworte in deinem typischen Stil 🍼✨."
        );
        
        const responseText = (response.content[0] as any).text || "";

        console.log("\n--- GENERATED NEWSLETTER v10.0 ---");
        console.log(responseText);
        console.log("----------------------------\n");

        const outputPath = path.join(process.cwd(), "save", "test_newsletter.md");
        fs.writeFileSync(outputPath, responseText);
        console.log(`  ✅ [V10.0] Newsletter saved to ${outputPath}`);
    } catch (err: any) {
        console.error("  ❌ [V10.0] Newsletter generation failed:", err.message);
    }
}

generateCustomNewsletter().catch(console.error);
