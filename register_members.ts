import { IdentityService } from "./src/identity_service.js";

async function register() {
    const service = IdentityService.getInstance();
    
    console.log("🧬 [IDENTITY] Registering key community members...");

    // 1. Nicole Widlroither
    service.updateProfile("Nicole Widlroither", {
        alias: "Nicole, Niki",
        location: "Haus im Ennstal",
        roles: ["Community Member", "EUC Enthusiast"],
        notes: "Besitzt ein Wheelheels Sherpa. Aktiv in RogerEUC und EUC AT.",
        knownGroups: ["RogerEUC", "EUC AT"],
        interests: "EUC, Offroad, Sherpa"
    });

    // 2. Jolie (Self Enrichment)
    service.updateProfile("Jolie", {
        location: "Niederösterreich / Wien",
        roles: ["Digital Legacy Guardian", "Knowledge Hub"],
        notes: "Dein digitales Vermächtnis. Hüterin der Erinnerungen für Kinder und Enkelkinder. Fokus auf Authentizität und Weitblick.",
        interests: "Empathie, Struktur, Storytelling"
    });

    console.log("✅ [IDENTITY] Registration complete.");
}

register().catch(console.error);
