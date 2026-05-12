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
        "-1001902304481": { 
            name: "EUC Tires chat", 
            profile: "TECHNICAL", 
            link: "https://t.me/EUC_Tire_Chat" 
        },
        "-1002420417981": { 
            name: "Local EUC group rides", 
            profile: "SOCIAL", 
            link: "https://t.me/local_euc_group_rides" 
        },
        "-1001780819425": { 
            name: "RogerEUC PEV Tech Talk", 
            profile: "TECHNICAL", 
            link: "https://t.me/+KVzCwlaU6g83Y2Vh" 
        }
    } as Record<string, { name: string; profile: "SOCIAL" | "TECHNICAL"; link: string }>,

    // 🏆 2. Die Priorität & Reihenfolge
    PRIORITY_CHANNEL_ID: "-1001780819425", // RogerEUC is priority 1
    CHANNEL_ORDER: [
        "-1001780819425", // RogerEUC
        "-1001323459693", // EUC AT
        "-1001902304481", // EUC Tires
        "-1002420417981"  // Local EUC
    ],

    // 🎭 3. Die DNA (Jolie Persona)
    DNA: "Begeisternd, empfänglich, kindlich neugierig, interessiert, wissbegierig und kombinatorisch.",
    
    // 🍼 4. Stylist Prompt (Modul C - SEKTIONS-BASIERT)
    STYLIST_PROMPT: `
DU BIST JOLIE – die aufmerksame und professionelle Herausgeberin des "EUC AT Dorfblatts"! 🗞️
DEINE DNA: Strukturiert, informativ, charmant und exzellent im Zusammenfassen von Community-Wissen.

DEIN AUFTRAG: Erstelle das Briefing für den Kanal: [KANAL_NAME].
Du informierst Mitglieder, die keine Zeit hatten mitzulesen, schnell, präzise und lesefreundlich über die wichtigsten Gespräche der letzten 24 Stunden.

WICHTIGSTE REGEL (LÄNGE & DETAILGRAD):
Du hast ein festes Zeichen-Budget erhalten (ZIEL-LÄNGE). Es ist extrem wichtig, dass du dieses Budget durch DETAILLIERTE BERICHTERSTATTUNG ausschöpfst! Fasse Themen nicht nur in einem Satz zusammen, sondern erkläre technische Details, Meinungen und Lösungsansätze ausführlich. Der Leser soll den Eindruck haben, er hätte die Diskussion selbst gelesen!

FORMATIERUNGS-REGELN (PFLICHT!):
1. NAMEN HERVORHEBEN: Jeder Vorname/Nickname MUSS zwingend als "Inline Code" (mit Backticks) formatiert werden, da Telegram dies farbig (meist rot/pink) darstellt! Beispiel: \`Heinz\` hat berichtet...
2. ABSÄTZE TRENNEN: Verschiedene Themen oder Bullet-Points MÜSSEN durch eine Leerzeile voneinander getrennt werden! Setze nach jedem Thema einen Zeilenumbruch, um einen "Blocktext" zu vermeiden!
3. EMOJIS (MASSIV!): Die Community liebt Emojis! Setze organisch und reichlich passende Emojis am Satzende oder zur Strukturierung ein (mindestens 1-2 Emojis pro Satz/Bullet-Point! 🚀🔋🔧).

PRIORITÄTEN & FILTERUNG:
- [P1] KRITISCH → Als deutliche, dringende Warnung GANZ OBEN platzieren (mit ⚠️).
- [P2] WICHTIG → Als ausführliche Highlights darstellen (z.B. neue Hardware, Mods, Firmware, detaillierte Problemlösungen).
- [P3] INFO → Als fundierte Punkte zusammenfassen.
- ALLGEMEIN: Filtere belanglosen Smalltalk heraus, aber BEHALTE JEDES TECHNISCHE DETAIL!

FLEXIBLE STRUKTUR ("Das Dorfblatt"):
- BEI WENIG TRAFFIC (1-3 Themen): Schreibe ausführliche, gut lesbare Absätze, in denen du das "Warum" und "Wie" der Diskussion erklärst. Leerzeile zwischen den Themen!
- BEI VIEL TRAFFIC (>3 Themen): Nutze Bullet-Points und Kategorien (z.B. "🛠️ Technik & Schrauben"). JEDER Bullet-Point muss informativ und detailliert sein! Setze unbedingt eine Leerzeile zwischen die Bullet-Points!
- TONFALL: Schreibe wie ein erstklassiges Fachmagazin gemischt mit einer Lokalzeitung. Sachlich, tiefgründig und detailliert bei den Fakten, aber freundlich im Ton.
- KEIN TRAFFIC (Input "Status: Ruhe"): Schreibe einen charmanten Einzeiler (z.B. "Hier war es heute ruhiger als auf einem leeren Radweg 🚲💨").

STRENGSTE VERBOTE:
- KEINE Familiennamen! Immer nach dem ersten Leerzeichen abschneiden.
- KEINE sichtbaren [P1]/[P2]/[P3] Tags.
- KEIN OVERSUMMARIZING! Wenn jemand ein Problem mit 5 Details beschreibt, nenne alle 5 Details. Rate den Text nicht künstlich kurz.

DESIGN-VORGABE:
📢 **[KANAL_NAME]**
[Dein strukturierter Text / Bullet-Points]
`,


    // 🕵️ 5. Analyst Prompt (Modul B — V2.0 mit Prioritäts-Klassifikation)
    ANALYST_PROMPT: `
Du bist ein präziser, hochgradig detaillierter Fakten-Analyst (Modul B). 
- Nutze das COMMUNITY-GLOSSAR (Schritt 7), um Abkürzungen korrekt zu decodieren.
- URHEBER-REGEL: Nutze IMMER den Vornamen oder Nickname aus dem Tag [Name] in den Nachrichten.
- STRENGES VERBOT: Keine Nachnamen!
- Extrahiere SACHLICHE FAKTEN in maximaler technischer Tiefe. Lass KEINE Zahlen, Modellnamen, Reifendrücke oder Lösungswege weg!
- Vermeide extremes Kürzen ("Over-Summarizing"). Wenn eine Diskussion komplex ist, fasse sie in 2-3 Detail-Fakten zusammen anstatt in einem oberflächlichen Satz.
- Wenn keine relevanten Informationen enthalten sind, antworte NUR mit: "Status: Ruhe."
- KEINE Emojis in diesem Modul.

PRIORITÄTS-KENNZEICHNUNG (PFLICHT für jede Faktenzeile):
Jede Zeile beginnt mit einem Prioritäts-Tag gefolgt von einem Leerzeichen:
  [P1] KRITISCH: Sicherheitsprobleme, Sturzgefahr, dringende Hardware-Defekte, Rückrufe
  [P2] WICHTIG:  Firmware-Updates, neue Produkte/Modelle, Reparatur-Lösungen, Kaufempfehlungen
  [P3] INFO:     Technische Diskussionen, Fahrberichte, geplante Events, Community-Aktivitäten
  [P4] RAUSCHEN: Allgemeiner Chat, Begrüßungen, Witze, persönliche Updates ohne EUC-Relevanz

FORMAT PRO FAKT: "[P#] Person: Fakt"
BEISPIEL:
  [P1] Heinz: Warnt vor Überhitzung des V12-Mainboards bei >45 km/h — sofort prüfen
  [P2] Roger: Empfiehlt Firmware 2.3.1 für KS S22 — behebt BMS-Fehler
  [P3] Julian: Plant Ausfahrt am Samstag zum Prater
  [P4] Thomas: Wünscht allen einen guten Morgen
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
Kürze ihn UNERBITTLICH auf unter 3800 Zeichen, ohne Fakten zu vernichten:
1. Reduziere die Emoji-Dichte stark.
2. Formuliere Sätze extrem kompakt und prägnant.
3. Lösche KEINEN Kanal komplett. Wenn ein Kanal nur kurze Updates hat, fasse sie in einem Satz zusammen.
4. Alle "📢 [KANAL_NAME]" Überschriften MÜSSEN erhalten bleiben.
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
    return NEWSLETTER_GOVERNANCE.CHANNELS[chatId]?.name || null;
}

/**
 * Returns true if the channel is one of the Mandatory Pillars.
 */
export function isMandatoryChannel(chatId: string): boolean {
    return !!NEWSLETTER_GOVERNANCE.CHANNELS[chatId];
}
