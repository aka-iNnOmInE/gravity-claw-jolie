/**
 * [Wiki Index Generator V1.1]
 * Scannt save/wiki/ und erstellt:
 * - save/wiki/INDEX.md   -> Alphabetisches A-Z Inhaltsverzeichnis
 * - save/wiki/TOC.md     -> Kategorisierte Uebersicht (Personen, Produkte, Orte, Recht)
 *
 * Aufruf: npx tsx scripts/generate_wiki_index.ts
 *
 * Encoding-Regel (Projekt-Standard): Alle Dateien werden explizit als UTF-8 geschrieben.
 * Keine Emojis in Schluessel-Variablen (PowerShell UTF-8 Kompatibilitaet).
 */

import * as fs from "fs";
import * as path from "path";

const WIKI_DIR = path.join(process.cwd(), "save", "wiki");
const INDEX_FILE = path.join(WIKI_DIR, "INDEX.md");
const TOC_FILE = path.join(WIKI_DIR, "TOC.md");
const ENCODING: BufferEncoding = "utf8";

// Kategorisierungs-Regeln (ASCII-Schluessel fuer PowerShell-Kompatibilitaet)
const CATEGORIES: Record<string, { label: string; keywords: string[] }> = {
    "persons": {
        label: "Personen",
        keywords: ["Gabriel", "Daniel", "Mario", "Hannes", "Andi", "David", "Nicole",
            "Julian", "Alexander", "Heinz", "Zach", "Hermann", "Nici", "Richard",
            "Konrad", "Tom", "Rengods", "Chedi"]
    },
    "euc_leaperkim": {
        label: "EUC-Modelle (Leaperkim/Veteran)",
        keywords: ["Lynx", "Sherman", "Oryx", "Patton", "SV", "LK", "LS", "Leaperkim", "Veteran"]
    },
    "euc_begode": {
        label: "EUC-Modelle (Begode/Gotway)",
        keywords: ["Begode", "Gotway", "Master", "Blitz", "Falcon", "ET_Max", "Commander",
            "Monster", "Nikola", "Mten", "EX30", "Panther", "Rocket", "XWay", "Aero"]
    },
    "euc_kingsong": {
        label: "EUC-Modelle (Kingsong)",
        keywords: ["Kingsong", "KingSong", "KS", "S18", "S22", "S16", "S19", "F18", "F22", "16x", "18XL"]
    },
    "euc_inmotion": {
        label: "EUC-Modelle (Inmotion)",
        keywords: ["Inmotion", "InMotion", "V11", "V12", "V13", "V14", "V8", "V9", "V10"]
    },
    "battery": {
        label: "Akkus & Lader",
        keywords: ["Battery", "Batterie", "Akku", "Lader", "Ladeger", "Charger", "Fastcharger",
            "BMS", "Cell", "Zelle", "Charging"]
    },
    "tires": {
        label: "Reifen",
        keywords: ["Reifen", "Tire", "Tyre", "Shinko", "Michelin", "Kenda", "Pirelli",
            "Bridgestone", "Knobby", "Battlax", "City_Grip", "Angel", "IRC"]
    },
    "pads": {
        label: "Pads & Zubehoer",
        keywords: ["Pad", "Pads", "Grizzla", "Clarkpads", "Heartcore", "FlexPads", "PowerKnob",
            "Bumper", "Pedal", "Pedale", "Trolley", "Handle"]
    },
    "legal": {
        label: "Recht & Regulation",
        keywords: ["Legal", "Regulation", "Gesetz", "StVO", "Kraftfahrzeug", "Kleinfahrzeug"]
    },
    "locations": {
        label: "Orte & POIs",
        keywords: ["Orte", "POI", "Track", "Wien", "Waidhofen", "Donaublick", "Wienerberg",
            "Forststrasse", "Wienerwald", "Hummer"]
    },
    "printing": {
        label: "3D-Druck",
        keywords: ["3D", "STL", "Bambu", "Prusa", "Filament", "TPU", "PLA", "Slicer", "Core_XY"]
    },
    "media": {
        label: "Kamera & Medien",
        keywords: ["GoPro", "Insta360", "DJI", "Camera", "Runcam", "Video", "Gopro"]
    },
    "safety": {
        label: "Schutzausruestung",
        keywords: ["Helm", "Helmet", "Leatt", "Schutz", "Handschuhe", "Stiefel", "Boots",
            "Protekt", "Guard", "Armor", "Fox", "Alpinestars"]
    },
};

function getPreview(filePath: string): string {
    try {
        const content = fs.readFileSync(filePath, { encoding: ENCODING });
        const lines = content.split("\n").filter(l => l.trim().length > 0);
        for (const line of lines.slice(1, 5)) {
            if (line.startsWith("-")) {
                return line.replace(/^-\s+\*\*[^:]+\*\*[^:]*:\s*/, "").slice(0, 90);
            }
        }
        return lines[0]?.replace(/^#+\s*/, "").slice(0, 80) || "";
    } catch {
        return "";
    }
}

function categorize(fileName: string): string {
    const name = fileName.replace(".md", "");
    for (const [key, { keywords }] of Object.entries(CATEGORIES)) {
        for (const kw of keywords) {
            if (name.toLowerCase().includes(kw.toLowerCase())) {
                return key;
            }
        }
    }
    return "other";
}

async function main() {
    console.log("[Wiki Index V1.1] Scanning directory: " + WIKI_DIR);

    const allFiles = fs.readdirSync(WIKI_DIR)
        .filter(f => f.endsWith(".md") && f !== "INDEX.md" && f !== "TOC.md" && f !== ".md" && f.replace(".md", "").length > 0)
        .sort((a, b) => a.localeCompare(b));

    console.log("[Wiki Index] Files found: " + allFiles.length);

    // INDEX.md (Alphabetisch A-Z)
    let indexContent = "# EUC Community Wiki -- Alphabetischer Index\n\n";
    indexContent += "> Automatisch generiert: " + new Date().toLocaleString("de-AT") + "\n";
    indexContent += "> Gesamt: **" + allFiles.length + " Artikel**\n\n---\n\n";

    let currentLetter = "";
    for (const file of allFiles) {
        const name = file.replace(".md", "");
        const firstChar = name[0].toUpperCase();

        if (firstChar !== currentLetter) {
            currentLetter = firstChar;
            indexContent += "\n## " + currentLetter + "\n\n";
        }

        const size = fs.statSync(path.join(WIKI_DIR, file)).size;
        const sizeStr = size > 1000 ? (size / 1024).toFixed(1) + " KB" : size + " B";
        const preview = getPreview(path.join(WIKI_DIR, file));
        const displayName = name.replace(/_/g, " ");

        indexContent += "- **" + displayName + "** *(" + sizeStr + ")* -- " + preview + "\n";
    }

    fs.writeFileSync(INDEX_FILE, indexContent, { encoding: ENCODING });
    console.log("[Wiki Index] INDEX.md written (" + allFiles.length + " entries)");

    // TOC.md (Kategorisiert)
    const byCategory: Record<string, string[]> = {};
    for (const file of allFiles) {
        const cat = categorize(file);
        if (!byCategory[cat]) byCategory[cat] = [];
        byCategory[cat].push(file);
    }

    let tocContent = "# EUC Community Wiki -- Kategorisierte Uebersicht\n\n";
    tocContent += "> Automatisch generiert: " + new Date().toLocaleString("de-AT") + "\n";
    tocContent += "> Gesamt: **" + allFiles.length + " Artikel**\n\n---\n\n";

    // Personen zuerst, dann nach Kategorie-Label sortiert
    const sortedKeys = Object.keys(byCategory).sort((a, b) => {
        if (a === "persons") return -1;
        if (b === "persons") return 1;
        const labelA = CATEGORIES[a]?.label || "Sonstiges";
        const labelB = CATEGORIES[b]?.label || "Sonstiges";
        return labelA.localeCompare(labelB);
    });

    for (const key of sortedKeys) {
        const files = byCategory[key];
        const label = CATEGORIES[key]?.label || "Sonstiges";
        tocContent += "\n## " + label + " (" + files.length + " Artikel)\n\n";
        for (const file of files.sort()) {
            const displayName = file.replace(".md", "").replace(/_/g, " ");
            tocContent += "- " + displayName + "\n";
        }
    }

    fs.writeFileSync(TOC_FILE, tocContent, { encoding: ENCODING });
    console.log("[Wiki Index] TOC.md written (" + Object.keys(byCategory).length + " categories)");

    console.log("\nDone! Files created:");
    console.log("  " + INDEX_FILE);
    console.log("  " + TOC_FILE);
}

main().catch(err => {
    console.error("[Wiki Index] ERROR:", err.message);
    process.exit(1);
});
