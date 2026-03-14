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
        "📡 **Web-Interface Status-LED:**",
        "• 🔘 **Grau:** Web-Server nicht erreichbar oder Seite lädt noch.",
        "• ⚠️ **Orange:** Browser verbunden, aber **Telegram-Bot ist offline**.",
        "• ✅ **Grün:** Alle Systeme bereit (Web & Telegram online).",
        "",
        "🧠 **Hinweis:** Jolie lernt aus deinen Korrekturen und merkt sich Fakten automatisch in deinem Benutzerprofil.",
    ].join("\n");

    return {
        text: helpText,
        speech: "Hier ist die Hilfe-Übersicht mit allen Befehlen. Soll ich sie dir im Detail vorlesen?"
    };
}
