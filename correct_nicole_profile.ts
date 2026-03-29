import { IdentityService } from "./src/identity_service.js";

async function correctProfiles() {
    const service = IdentityService.getInstance();
    
    console.log("🧬 [IDENTITY] Correcting Nicole Widlroither & Separating Identities...");

    // 1. Nicole Widlroither (Sovereign Profile from Telegram Screenshot)
    service.updateProfile("Nicole Widlroither", {
        alias: "Nicole W.",
        location: "Bregenz, Vorarlberg",
        roles: ["Community Member", "V14 Rider"],
        notes: "Abgebildet mit Inmotion V14. Befreundet mit Mario Kern. Wohnt in Bregenz.",
        knownGroups: ["EUC AT", "Austrian PEV Crew", "E-Sk8 Vienna", "Local EUC group rides", "BEGODE OFFICIAL SERVICE", "P6 Group Order"],
        interests: "V14, Group Rides, PEV Community",
        visualTraits: "Blond, sportlich, Helm-Trägerin"
    });

    // 2. Nicole (Heinz' Tochter - Separate ID for Chat Context)
    // We use a different name to avoid the mix-up in the LLM context.
    service.updateProfile("Nicole (Tochter)", {
        alias: "Nicole",
        relationship: "Tochter von Heinz",
        roles: ["Project Support"],
        notes: "Unterstützt bei der Flugberatung (Kuba-Wien) und beim Testen von Jolie.",
        interests: "Reiseplanung, VPN-Optimierung, Project Feedback"
    });

    // 3. Mario Kern (Cross-Link)
    service.updateProfile("@euc_mario", {
        notes: "Mit-Gründer von EUC Sports Austria. Befreundet mit Nicole Widlroither (ebenfalls Bregenz)."
    });

    console.log("✅ [IDENTITY] Correction complete. Singular Truth Restored.");
}

correctProfiles().catch(console.error);
