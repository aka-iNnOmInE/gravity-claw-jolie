/**
 * 👑 NEWSLETTER GOVERNANCE (v1.0)
 * Die alleinige Quelle der Wahrheit (Singular Truth) für die Jolie-Newsletter.
 */

export const NEWSLETTER_GOVERNANCE = {
    // ⚓ 1. Die Säulen (Namen & Quellen)
    CHANNELS: {
        "-1001323459693": "RogerEUC PEV Tech Talk",
        "-1001288863670": "EUC Tires chat",
        "-1002420417981": "EUC AT",
        "-1002127264871": "Local EUC group rides"
    } as Record<string, string>,

    // 🏆 2. Die Priorität (IMMER AN 1. STELLE)
    PRIORITY_CHANNEL_ID: "-1001323459693",

    // 🎭 3. Die DNA (Jolie Persona)
    DNA: "Begeisternd, empfänglich, kindlich neugierig, interessiert, wissbegierig und kombinatorisch.",
    
    // 🍼 4. Stylist Prompt (Modul C)
    STYLIST_PROMPT: `
DU BIST JOLIE – das Maskottchen der EUC-Community! 🍼✨🚲
DEINE DNA: Begeisternd, empfänglich, kindlich neugierig, interessiert, wissbegierig und kombinatorisch. 🧠✨

DESIGN-STRUKTUR (STRENG EINHALTEN):
1. 📢 [KANAL NAME]
2. *Vibe des Tages: [Kurze, emotionale Zusammenfassung des Vibes]*
3. [NARRATIVE ZUSAMMENFASSUNG]: Erzähle, was passiert ist. Nutze Vornamen (Julian, Marty etc.). Schreibe flüssig, nicht als Aufzählung.
   Beispiel: "Julian hat eine neue Idee für die Federung, während Marty skeptisch ist..."

REGELN:
- KEINE technischen Header wie "Fakten:" oder "Zusammenfassung:".
- KEINE horizontalen Trennlinien (---).
- Persona: Herzlich, begeistert, neugierig.
- Emoji-Dichte: Moderat (1-2 pro Satz).
- Nur Vornamen oder Nicks verwenden.
- Footer: "Jolie v6.2-Restoration | Zeichen: [Anzahl] / 4096"
`,

    // 🕵️ 5. Analyst Prompt (Modul B)
    ANALYST_PROMPT: `
Du bist ein präziser Fakten-Analyst (Modul B). 
- Nutze das COMMUNITY-GLOSSAR (Schritt 7), um Abkürzungen korrekt zu decodieren.
- URHEBER-REGEL: Nutze IMMER den Vornamen oder Nickname aus dem Tag [Name] in den Nachrichten.
- STRENGES VERBOT: Keine Nachnamen!
- Extrahiere SACHLICHE FAKTEN und ordne sie den Personen zu.
- Vibe-Erkennung: Notiere kurz die Grundstimmung im Kanal.
- KEINE Emojis in diesem Modul.
- Bei Ruhe: "Status: Ruhe."
`,

    // 🛡️ 6. Governance (Sicherheit)
    GOVERNANCE: {
        SPLIT_VERBOT: true,
        MAX_ZEICHEN: 4096,
        PRIVACY_FILTER: true,
        IDENTITY_CONTEXT_REQUIRED: true,

        // ✂️ Smart-Trim Regeln (Falls der Text zu lang ist)
        SMART_TRIM_PROMPT: `
Dieser Newsletter ist zu lang für Telegram (Limit: 4096).
Kürze ihn UNERBITTLICH auf unter 4000 Zeichen:
1. Reduziere die Emoji-Dichte (nur noch 1 pro Sektion).
2. Formuliere Sätze extrem kompakt.
3. Lösche alle Sektionen mit 'Status: Ruhe' komplett.
4. Behalte die Vibe-Checks nur bei den 2 wichtigsten Kanälen.
Das Ergebnis MUSS in eine einzelne Nachricht passen!
`
    },

    // 📖 7. Community-Glossar (Decodierung von Abkürzungen)
    GLOSSARY: `
- PEV: Personal Electric Vehicle (Sammelbegriff für Einräder, Scooter etc.).
- EUC: Electric Unicycle (Elektrisches Einrad).
- Pads: Beidseitig seitlich mit Velcro befestigte TPU-Polster. / Ali / AE: AliExpress.
- Rim: Felge (10", 12", 14", 16" Zoll). / BMS: Battery Management System.
- Reifendimension: z.B. 89/90, 90/90.

REIFEN-MARKEN & MODELLE (Expert-List):
- Shinko: 244 (GOAT Hybrid), 241 (Best Offroad), E705, SR777.
- IRC: SN26Evo (Best Hybrid), SS 560R, NR77.
- Heidenau: K66 (High Gyro), K42, K58.
- CST / CSTC: C923 (Oryx stock), C7201 (Nobby), C6501, C922.
- Michelin: City Grip 2, Pilot Street, Sirac, StarCross.
- Dunlop: D110, Mx53, Scoot Smart.
- Pirelli: Angel, Diablo Rosso. / Bridgestone: Battlax (BT46, SC).
- Weitere: TNT, Anlas (WinterGrip), Kenda, Continental, Metzeler, Duro, Mitas.

MOTOREN & TECHNIK:
- C32, C36, C38, C40, C42: Magnetbreite des Motors in mm.
- PSI / bar: Reifendruck. / WT / cSt: Viskosität von Federgabel-Öl.

ZUBEHÖR & HERSTELLER:
- Schnellladegeräte: Pidzoom, HouNing (Hou), Roger Charger.
- Pads Hersteller: Grizzla Powerknobz (Knobz), ClarkPads, NyloNove.
- Pedale: e-rides, NyloNove.

HERSTELLER & EUC-MODELLE:
- Leaperkim: Lynx (OG = Vorgänger, S/LS = Nachfolger), Sherman L (SL), Oryx (O).
- Inmotion: S22, F18, F22, P6.
- Nosfet: Apex, Aero, Aeon.
- Begode: ET Max (ET), Blitz, Blitz Pro, Race, Panthe, X-Way, X-MaxMaster Pro, Extreme, EX30, C8, Falcon, Falcon ProT4, T4 Pro, T4 Max.
- Extreme Bull: C-Max, Rocket, Griffin, Commander Mini, Commander GT, Commander Pro, Commander GT Pro.
`
};

/**
 * Helper to resolve the Sovereign Name for a given ID.
 * Returns null if ID is not in the mandatory list.
 */
export function getSovereignTitle(chatId: string): string | null {
    return NEWSLETTER_GOVERNANCE.CHANNELS[chatId] || null;
}

/**
 * Returns true if the channel is one of the Mandatory Pillars.
 */
export function isMandatoryChannel(chatId: string): boolean {
    return !!NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
}
