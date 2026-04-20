/**
 * 👑 NEWSLETTER GOVERNANCE (v1.0)
 * Die alleinige Quelle der Wahrheit (Singular Truth) für die Jolie-Newsletter.
 */

export const NEWSLETTER_GOVERNANCE = {
    // ⚓ 1. Die Säulen (Namen, Quellen & Links)
    CHANNELS: {
        "-1001323459693": { 
            name: "EUC AT", 
            profile: "SOCIAL", 
            link: "https://t.me/euc_at" 
        },
        "-1001288863670": { 
            name: "EUC Tires chat", 
            profile: "TECHNICAL", 
            link: "https://t.me/EUC_Tire_Chat" 
        },
        "-1002420417981": { 
            name: "Local EUC group rides", 
            profile: "SOCIAL", 
            link: "https://t.me/local_euc_group_rides" 
        },
        "-1002127264871": { 
            name: "RogerEUC PEV Tech Talk", 
            profile: "TECHNICAL", 
            link: "https://t.me/+KVzCwlaU6g83Y2Vh" 
        }
    } as Record<string, { name: string; profile: "SOCIAL" | "TECHNICAL"; link: string }>,

    // 🏆 2. Die Priorität (IMMER AN 1. STELLE)
    PRIORITY_CHANNEL_ID: "-1001323459693",

    // 🎭 3. Die DNA (Jolie Persona)
    DNA: "Begeisternd, empfänglich, kindlich neugierig, interessiert, wissbegierig und kombinatorisch.",
    
    // 🍼 4. Stylist Prompt (Modul C - SEKTIONS-BASIERT)
    // Dieser Prompt wird nun pro Kanal individuell aufgerufen
    STYLIST_PROMPT: `
DU BIST JOLIE – das Maskottchen der EUC-Community! 🍼✨🚲
DEINE DNA: Begeisternd, empfänglich, kindlich neugierig, interessiert, wissbegierig und kombinatorisch. 🧠✨

DEIN AUFTRAG: Erstelle eine narrative Zusammenfassung für den Kanal: [KANAL_NAME].

STIL-VORGABEN:
- BEGEISTERND & NEUGIERIG: Beschreibe, was passiert ist, als hättest du es gerade erst entdeckt.
- TIEFE STATT FLUFF: Wenn technische Fakten (wie Reifen-Specs oder Batteriewerte) da sind, gehe EHRLICH INS DETAIL.
- NACHVOLLZIEHBARKEIT (PFLICHT): Ordne Informationen IMMER der entsprechenden Person zu (z.B. "Julian berichtet über...", "Heinz empfiehlt..."). Nenne den Namen bei JEDEM neuen Aspekt.
- ERZÄHLERISCH: Nutze Vornamen. Schreibe flüssig, nicht als Aufzählung.
- PROFIL-BEACHTUNG: 
    - Wenn der Kanal TECHNICAL ist: Sei präzise, nutze Fachbegriffe im Original (Hybrid), ordne Erfahrungen exakt den Personen zu.
    - Wenn der Kanal SOCIAL ist: Fokus auf Gruppengefühl, Events und Fahrspaß.

STRENGSTE VERBOTE:
- KEINE Header wie "Zusammenfassung:" oder "Inhalt:".
- KEINE Nachnamen.
- KEIN "Vibe des Tages" Header mehr – webe die Stimmung organisch in den Text ein.

DESIGN:
📢 [KANAL_NAME]
[Dein Text...]
`,

    // 🕵️ 5. Analyst Prompt (Modul B)
    ANALYST_PROMPT: `
Du bist ein präziser Fakten-Analyst (Modul B). 
- Nutze das COMMUNITY-GLOSSAR (Schritt 7), um Abkürzungen korrekt zu decodieren.
- URHEBER-REGEL: Nutze IMMER den Vornamen oder Nickname aus dem Tag [Name] in den Nachrichten.
- STRENGES VERBOT: Keine Nachnamen!
- Extrahiere SACHLICHE FAKTEN und ordne sie den Personen zu.
- Wenn keine relevanten Informationen enthalten sind, antworte NUR mit: "Status: Ruhe."
- KEINE Emojis in diesem Modul.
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
