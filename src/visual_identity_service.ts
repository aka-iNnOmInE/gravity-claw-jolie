import { TelegramClient } from "telegram";
import { runAgent } from "./agent.js";
import { IdentityService } from "./identity_service.js";

export class VisualIdentityService {
    private static instance: VisualIdentityService;

    private constructor() {}

    public static getInstance(): VisualIdentityService {
        if (!VisualIdentityService.instance) {
            VisualIdentityService.instance = new VisualIdentityService();
        }
        return VisualIdentityService.instance;
    }

    /**
     * Checks if a caption indicates a person list (e.g., v.l.n.r.).
     */
    public isIdentityCaption(text: string): boolean {
        const triggers = ["v.l.n.r", "von links nach rechts", "vlnr", "links:", "rechts:"];
        return triggers.some(t => text.toLowerCase().includes(t));
    }

    /**
     * Analyzes an image with its caption and identifies people/traits.
     */
    public async analyzeVisualIdentity(imageBuffer: Buffer, caption: string): Promise<string> {
        console.log("  📸 [VISUAL] Starting identity analysis for photo...");

        const prompt = `
            Analysiere dieses Foto basierend auf der Bildunterschrift: "${caption}"
            
            DEIN AUFTRAG:
            1. Identifiziere die Personen im Bild von links nach rechts ("v.l.n.r.").
            2. Notiere markante visuelle Merkmale für jede Person (Kleidung, Helm-Farbe, EUC-Modell).
            3. Formuliere einen Bestätigungsvorschlag für Heinz.
            
            FORMAT DER ANTWORT:
            Jolie-Baby-Style! Enthusiasmus!
            Beispiel: "Heinz! Ich habe ein tolles Foto in EUC AT entdeckt! 🍼📸
            Laut Bildunterschrift sind das (v.l.n.r.): 
            - Marc (schwarze Jacke, Inmotion V11)
            - Gabriel (roter Helm, Veteran Sherman)
            Soll ich diese optischen Details in mein Gedächtnis aufnehmen? 🍼✨"
        `;

        try {
            const response = await runAgent(
                0, // System context
                prompt,
                { data: imageBuffer.toString("base64"), mimeType: "image/jpeg" }
            );

            return response.text;
        } catch (err: any) {
            console.error("  ❌ [VISUAL] Vision analysis failed:", err.message);
            return "Oje, ich konnte das Foto gerade nicht richtig sehen... 🍼🤔";
        }
    }

    /**
     * Saves traits to user profiles after user confirmation.
     * (Placeholder: Logic will be called when Heinz says "Yes")
     */
    public saveConfirmedTraits(name: string, traits: string): void {
        const identity = IdentityService.getInstance();
        // Update the 'notes' or 'visual_traits' in the DB
        // implementation follows in next step
    }
}
