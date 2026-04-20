import * as fs from "fs";
import * as path from "path";

const botPath = path.join(process.cwd(), "src", "bot.ts");
let content = fs.readFileSync(botPath, "utf-8");

// Wir suchen den Dispatch-Block in der v15.0
const oldDispatchMarker = "await client.sendMessage(targets[0], { message: finalNewsletterText, parseMode: \"markdown\" });";

const startIdx = content.indexOf(oldDispatchMarker);
if (startIdx === -1) {
    console.error("❌ Konnte v15.0 Dispatch-Marker nicht finden!");
    process.exit(1);
}

const newDispatchBlock = `
                // 📏 [V15.1] The Iron Limit (4096 chars)
                let newsletterToSend = finalNewsletterText;
                if (newsletterToSend.length > 4000) {
                    console.log(\`✂️ [SMART-TRIM] Newsletter zu lang (\${newsletterToSend.length} Zeichen). Komprimiere...\`);
                    const trimPrompt = \`Dieser Newsletter ist mit \${newsletterToSend.length} Zeichen zu lang für eine einzelne Nachricht. 
Kürze ihn UNERBITTLICH auf unter 4000 Zeichen:
- Reduziere die Emoji-Dichte drastisch (maximal 1 pro Absatz).
- Halte die narrative Struktur bei, aber formuliere Sätze extrem kompakt.
- Das Ergebnis MUSS in eine einzige Nachricht passen!
\\n\\nInhalt:\\n\${newsletterToSend}\`;
                    
                    const trimResponse = await runAgent(targets[0], trimPrompt, undefined, primaryUserId, "Jolie-System", "summarization", undefined, client, true);
                    newsletterToSend = trimResponse.text;
                }

                await client.sendMessage(targets[0], { message: newsletterToSend, parseMode: "markdown" });
`;

const updatedContent = content.substring(0, startIdx) + newDispatchBlock + content.substring(startIdx + oldDispatchMarker.length);
fs.writeFileSync(botPath, updatedContent, "utf-8");
console.log("✅ bot.ts auf v15.1 gehärtet (Iron Limit & Emoji-Regulation aktiv)!");
