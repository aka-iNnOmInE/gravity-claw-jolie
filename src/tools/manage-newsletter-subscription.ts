import { NewsletterService } from "../newsletter_service.js";

interface SubscriptionInput {
    action: "add" | "remove" | "list";
    targetId?: number;
    targetName?: string;
}

/**
 * manage_newsletter_subscription: Allows the agent to manage the newsletter whitelist.
 */
export async function manage_newsletter_subscription(input: SubscriptionInput): Promise<string> {
    const service = NewsletterService.getInstance();

    switch (input.action) {
        case "add":
            if (!input.targetId) return "❌ Fehler: Keine Ziel-ID angegeben.";
            const added = service.addRecipient(input.targetId, input.targetName || "Unbekannt");
            return added 
                ? `✅ ${input.targetName || input.targetId} wurde erfolgreich zur Newsletter-Liste hinzugefügt.`
                : `⚠️ ${input.targetId} ist bereits auf der Liste.`;

        case "remove":
            if (!input.targetId) return "❌ Fehler: Keine Ziel-ID angegeben.";
            const removed = service.removeRecipient(input.targetId);
            return removed
                ? `✅ ID ${input.targetId} wurde von der Newsletter-Liste entfernt.`
                : `⚠️ ID ${input.targetId} war nicht auf der Liste.`;

        case "list":
            const list = service.getWhitelist();
            if (list.length === 0) return "Die Newsletter-Whitelist ist aktuell leer.";
            const entries = list.map(r => `- ${r.name} (ID: ${r.id}, seit: ${new Date(r.addedAt).toLocaleDateString()})`).join("\n");
            return `### 🗞️ Aktuelle Newsletter-Whitelist:\n${entries}`;

        default:
            return "❌ Unbekannte Aktion.";
    }
}
