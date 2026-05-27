/**
 * Generates the system help text, including command overviews and UI explanations.
 */
export function getSystemHelpText(): { text: string; speech: string } {
    const helpText = [
        "❓ **Gravity Claw - Hilfe & Befehle**",
        "",
        "🎤 **Verfügbare Befehle:**",
        "• **/status** (oder 'Status') - Zeigt Systemmetriken, Modell-Info & Speicherstatus.",
        "• **/voice [on/off]** - Aktiviert oder deaktiviert die Sprachausgabe (TTS).",
        "• **/help** (oder 'Help') - Zeigt diese Übersicht.",
        "",
        "🧠 **Gedächtnis-Verwaltung (Admin):**",
        "• **/search [Begr]** - Durchsucht das Fakten-Wissen.",
        "• **/forget [ID]** - Löscht einen Fakt restlos.",
        "• **/correct [ID] [Text]** - Überschreibt einen Fakt.",
        "",
        "📡 **Web-Interface Status-LED:**",
        "• 🔘 **Grau:** Web-Server nicht erreichbar oder Seite lädt noch.",
        "• ⚠️ **Orange:** Browser verbunden, aber **Telegram-Bot ist offline**.",
        "• ✅ **Grün:** Alle Systeme bereit (Web & Telegram online).",
        "",
        "💡 **Hinweis:** Jolie lernt aus deinen Korrekturen und merkt sich Fakten automatisch im Vektor-Speicher.",
    ].join("\n");

    return {
        text: helpText,
        speech: "Hier ist die Hilfe-Übersicht mit allen Befehlen. Soll ich sie dir kurz zusammenfassend vorlesen?"
    };
}

/**
 * Generates a human-friendly spoken summary of the help text.
 */
export function getSystemHelpSummary(): string {
    return [
        "Gerne! Ich habe drei Hauptbereiche für dich.",
        "Erstens: Mit dem Status-Befehl zeige ich dir meine technische Gesundheit, die genutzten Modelle und wie viele Credits wir diesen Monat noch haben.",
        "Zweitens: Über den Voice-Befehl kannst du meine Sprachausgabe jederzeit ein- oder ausschalten.",
        "Und Drittens: Im Web-Interface zeigt dir eine kleine Status-LED oben links, ob ich gerade online bin. Bei Grün ist alles in Ordnung.",
        "Hast du zu einem dieser Punkte noch eine genauere Frage?"
    ].join(" ");
}
