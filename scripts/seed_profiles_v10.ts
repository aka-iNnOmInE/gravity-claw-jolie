import { IdentityService } from "../src/identity_service.js";

async function seed() {
    const identityService = IdentityService.getInstance();
    console.log("🧬 Seeding Identity Hub v10.0 (Ultimate Completion)...");

    const profiles = [
        {
            userName: "@Gerhardt",
            data: {
                alias: "Julian Gerhardt, Julian",
                roles: ["Owner of EUC Tires Chat", "P6 Expert", "Community Leader"],
                location: "Schweiz",
                interests: "Pannensicherheit, Reifenprofile, Bridgestone Battlax, P6 Suspension",
                characterVibe: "Technisch präzise, hilfsbereit, tiefes Fachwissen"
            }
        },
        {
            userName: "@S_D_9_1",
            data: {
                alias: "Daniel Schemela, Daniel",
                roles: ["Gründer von EUC Sports Austria", "Sherman L Experte"],
                location: "Haus im Ennstal",
                interests: "Sherman L, Event-Organisation, Sportliche Fahrweise",
                characterVibe: "Sportlich, initiativreich, Community-fokussiert"
            }
        },
        {
            userName: "@DanielDada",
            data: {
                alias: "Daniel, @DanielDada",
                relationship: "Julians Bruder",
                roles: ["Community Member"],
                location: "Unbekannt",
                interests: "Schinken, Community Event Support",
                characterVibe: "Familienverbunden, humorvoll",
                notes: "Daniel ist der Bruder von Julian Gerhardt."
            }
        },
        {
            userName: "Daniel_Krems",
            data: {
                alias: "Daniel, Nähe Krems",
                roles: ["S18-Fahrer", "Community Member"],
                location: "Nähe Krems (KS S18)",
                interests: "S18, Kingsong, Regional Rides",
                characterVibe: "Erfahren, regional vernetzt",
                notes: "Daniel aus Krems, fährt ein Kingsong S18."
            }
        },
        {
            userName: "Günther",
            data: {
                alias: "Günther",
                roles: ["Community Member"],
                location: "Unbekannt",
                interests: "EUC Group Rides, EUC AT",
                characterVibe: "Aktiv in lokalen Gruppen",
                notes: "Regelmäßiger Teilnehmer an Ausfahrten."
            }
        },
        {
            userName: "SmEe Storm",
            data: {
                alias: "SmEe Storm",
                roles: ["Community Member"],
                location: "Unbekannt",
                interests: "Local EUC Group Rides",
                characterVibe: "Engagiert in der lokalen Szene",
                notes: "Teilnehmer an lokalen Group Rides."
            }
        },
        {
            userName: "@euc_mario",
            data: {
                alias: "Mario Kern, Mario",
                roles: ["Mit-Gründer von EUC Sports Austria", "Sherman L & Patton Experte"],
                location: "Bregenz",
                interests: "Patton, Sherman L, Suspension Tuning, Tourenplanung",
                characterVibe: "Erfahren, technisch versiert, gesellig"
            }
        },
        {
            userName: "@GS909090",
            data: {
                alias: "Gabriel Stephan, Gabriel",
                roles: ["Gründer von EUC Sports Austria", "Begode-Spezialist", "Veteran"],
                location: "Salzburg",
                interests: "Lynx, XWay, Master pro, Falcon, Begode Service",
                characterVibe: "Gründermentor, technisch exzellent"
            }
        },
        {
            userName: "@Tom_aka_RideChargeRepeat",
            data: {
                alias: "Tom Himetzberger, Tom",
                roles: ["Ride Charge Repeat Admin", "E-Skate & S22 Profi"],
                location: "Purkersdorf",
                interests: "S22, V10F, E-Skate (Hadean), Charging infrastructure",
                characterVibe: "Abenteuerlustig, technisch interessiert"
            }
        },
        {
            userName: "@woaawo",
            data: {
                alias: "Andreas Wolfger, Andreas",
                roles: ["Racer", "S22 Fan"],
                location: "Linz",
                interests: "Racing, Speed, S22 Maintenance",
                characterVibe: "Sportlich, direkt, fokussiert"
            }
        },
        {
            userName: "@Usakhu",
            data: {
                alias: "Armin, @Usakhu",
                roles: ["S22Pro Spezialist", "Wien Community Member"],
                location: "Wien (23.)",
                interests: "S22Pro, Technical Repairs",
                characterVibe: "Technisch versiert, ruhig"
            }
        },
        {
            userName: "@OneWheelHolic",
            data: {
                alias: "Michael Krumpl, Michael",
                roles: ["OneWheel Expert", "EUC Collector"],
                location: "Wien (10.)",
                interests: "OneWheel, Rare EUCs",
                characterVibe: "Leidenschaftlicher Sammler"
            }
        },
        {
            userName: "Robonda",
            data: {
                alias: "Robonda",
                roles: ["S19 Pro Profi"],
                location: "Wien (12.)",
                interests: "S19 Pro, Kingsong",
                characterVibe: "Erfahren"
            }
        },
        {
            userName: "@JohannesNaumann",
            data: {
                alias: "Johannes Naumann, Johannes",
                roles: ["Rocket Expert", "Community Contributor"],
                location: "Rocket v. Gabriel",
                interests: "Rocket, Technical Support",
                characterVibe: "Dynamisch"
            }
        },
        {
            userName: "Richard Voss",
            data: {
                alias: "Richard Voss, Richard",
                roles: ["EUC Sports Austria Gründer", "V14 Spezialist", "Aero Profi"],
                location: "Gumpoldskirchen",
                interests: "V14, Aero, Racing, Events",
                characterVibe: "Engagiert, technisch erfahren",
                notes: "Richard ist ein Gründungsmitglied von EUC Sports Austria."
            }
        },
        {
            userName: "@Marcmaroc",
            data: {
                alias: "Marco EUC Twin, Marco",
                roles: ["Commander Mini Experte", "Community Member"],
                location: "10; Wien (EB Commander Mini)",
                interests: "Commander Mini, Begode, Technical Support",
                characterVibe: "Technisch interessiert, aktiv in Begode Gruppen",
                notes: "Marco fährt ein Extreme Bull Commander Mini."
            }
        },
        {
            userName: "@supersuperaaron",
            data: {
                alias: "Aaron Heimel, Aaron",
                roles: ["Lynx Experte", "Community Member"],
                location: "18; Lynx",
                interests: "Lynx, LeaperKim, High-speed Stability",
                characterVibe: "Dynamisch, fahrbegeistert",
                notes: "Aaron fährt ein LeaperKim Lynx."
            }
        },
        {
            userName: "Hermann Lindner",
            data: {
                alias: "Hermann Lindner, Hermann",
                roles: ["S22-Fahrer", "Community Member"],
                location: "Innsbruck (S22)",
                interests: "S22, Kingsong, Mountain Rides",
                characterVibe: "Erfahren, heimatverbunden",
                notes: "Hermann fährt ein Kingsong S22 in Innsbruck."
            }
        },
        {
            userName: "Alexander Mayer",
            data: {
                alias: "Alexander Mayer, Alexander",
                roles: ["Sherman L Experte", "Community Member"],
                location: "22; Wien (Sherman L)",
                interests: "Sherman L, Racing, xERace",
                characterVibe: "Aktiv, technisch versiert",
                notes: "Alexander fährt ein Sherman L im 22. Bezirk."
            }
        },
        {
            userName: "Marc Weiss",
            data: {
                alias: "Marc Weiss, Marc",
                roles: ["Community Member"],
                location: "Wien",
                interests: "P6, EUC Group Rides",
                characterVibe: "Positiv (jipijejoooo), fahrbegeistert",
                notes: "Marc ist im P6 Group Order Chat aktiv."
            }
        },
        {
            userName: "@TheGreenHansel",
            data: {
                alias: "Hannes Wibiral, Hannes",
                roles: ["V14 & S22 Pro Experte", "Community Member"],
                location: "10; Wien (V14, S22 Pro)",
                interests: "V14, S22 Pro, Kingsong, Technical Tuning",
                characterVibe: "Technisch versiert, erfahren",
                notes: "Hannes ist am 19.12.1983 geboren und fährt V14 und S22 Pro."
            }
        },
        {
            userName: "@EfeAusAT",
            data: {
                alias: "Efe.",
                roles: ["E-Scooter Experte", "Community Member"],
                location: "Wien (E-Scooter)",
                interests: "E-Scooter, Micro-Mobility",
                characterVibe: "Aktiv, interessiert",
                notes: "Efe ist mit dem E-Scooter in Wien unterwegs."
            }
        },
        {
            userName: "@meriwald",
            data: {
                alias: "meriwald, René",
                roles: ["Owner of Pads Liberation EUC Chat", "Begode Fan & Tech Club Admin"],
                location: "Unbekannt",
                interests: "Begode, Pads Liberation, Tech Tuning",
                characterVibe: "Philosophisch (René Descartes Zitat), engagiert",
                notes: "Eigentümer des Pads Liberation EUC Chat."
            }
        },
        {
            userName: "@RogerEUC",
            data: {
                alias: "Roger Hajali, Roger",
                roles: ["Owner of RogerEUC PEV Tech Talk", "Creator of Roger Charger", "Seller"],
                location: "Unbekannt",
                interests: "Roger Charger, PEV Tech, Charging Solutions",
                characterVibe: "Unternehmerisch, technisch innovativ",
                notes: "Roger Hajali ist der Betreiber des Tech Talk Kanals und Entwickler des Roger Chargers."
            }
        },
        {
            userName: "@voltangle",
            data: {
                alias: "Voltangle, UA Embedded Dev",
                roles: ["Reverse Engineer", "Embedded Dev", "EUC Instructor", "Racer"],
                location: "CZ / UA",
                interests: "Reverse Engineering, Neovim, Racing, Embedded Systems",
                characterVibe: "Technisch exzellent, analytisch",
                notes: "Voltangle ist ein erfahrener Entwickler und Rennfahrer."
            }
        },
        {
            userName: "@apat87",
            data: {
                alias: "Patrick Aigelsreiter, Patrick",
                roles: ["xERace Brno Organisation", "Sherman S Spezialist", "EUC Sports Austria Gründer"],
                location: "Petzenkirchen",
                interests: "xERace, Sherman S, Racing Events",
                characterVibe: "Organisatorisch stark"
            }
        }
    ];

    for (const p of profiles) {
        console.log(`  🌱 Seeding ${p.userName}...`);
        identityService.updateProfile(p.userName, {
            alias: p.data.alias,
            relationship: (p.data as any).relationship || undefined,
            roles: p.data.roles,
            location: p.data.location,
            interests: p.data.interests,
            characterVibe: p.data.characterVibe,
            notes: (p.data as any).notes || undefined
        });
    }

    console.log("✅ All 15 profiles updated in Identity Hub!");
}

seed().catch(console.error);
