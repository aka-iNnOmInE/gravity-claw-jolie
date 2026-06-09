import { getGmailApi } from "../google-auth.js";

// --- List Emails Tool ---
export const googleGmailListTool = {
    name: "google_gmail_list",
    description: "Lists recent emails from a specific Google account.",
    inputSchema: {
        type: "object",
        properties: {
            account: { type: "string", enum: ["main", "assistant"], description: "Which account to check" },
            maxResults: { type: "integer", description: "How many emails to fetch (default 5)", default: 5 }
        },
        required: ["account"]
    }
};

export async function executeGoogleGmailList(input: Record<string, unknown>): Promise<string> {
    const { account, maxResults = 5 } = input as { account: "main" | "assistant"; maxResults?: number };
    try {
        const gmail = await getGmailApi(account);
        const res = await gmail.users.messages.list({
            userId: "me",
            maxResults,
        });

        const messages = res.data.messages;
        if (!messages || messages.length === 0) {
            return `No messages found in the ${account} inbox.`;
        }

        const results = [];
        for (const msg of messages) {
            const detail = await gmail.users.messages.get({
                userId: "me",
                id: msg.id!,
                format: "metadata",
                metadataHeaders: ["Subject", "From", "Date"]
            });
            const headers = detail.data.payload?.headers;
            const subject = headers?.find(h => h.name === "Subject")?.value || "(No Subject)";
            const from = headers?.find(h => h.name === "From")?.value || "Unknown";
            results.push(`✉️ From: ${from}\n   Subject: ${subject}\n   Snippet: ${detail.data.snippet}`);
        }

        return `Recent emails for ${account} account:\n\n${results.join("\n\n")}`;
    } catch (error: any) {
        console.error("❌ Google Gmail List Error:", error);
        
        // 🛡️ [V18.1] User-friendly error for revoked tokens (Prevent Thought Loop)
        if (error.message?.includes("invalid_grant")) {
            return `[FATAL ERROR] DO NOT RETRY! Auth expired. Tell the user exactly this: Mein Zugriff auf das Google-Konto (${account}) ist abgelaufen. Bitte erneuere die Anmeldung über /login.`;
        }
        
        return `Error fetching Gmail for ${account}: ${error.message}`;
    }
}

// --- Send Email Tool ---
export const googleGmailSendTool = {
    name: "google_gmail_send",
    description: "Sends an email from the Assistant Google account (assi.openclaw@gmail.com). Not allowed for main account.",
    inputSchema: {
        type: "object",
        properties: {
            to: { type: "string", description: "Recipient email address" },
            subject: { type: "string", description: "Email subject" },
            body: { type: "string", description: "Email body text" }
        },
        required: ["to", "subject", "body"]
    }
};

export async function executeGoogleGmailSend(input: Record<string, unknown>): Promise<string> {
    const { to, subject, body } = input as any;
    try {
        const gmail = await getGmailApi("assistant"); // Strictly assistant
        
        const utf8Subject = `=?utf-8?B?${Buffer.from(subject).toString('base64')}?=`;
        const str = [
            `To: ${to}`,
            `Subject: ${utf8Subject}`,
            'Content-Type: text/plain; charset=utf-8',
            'Content-Transfer-Encoding: 7bit',
            '',
            body
        ].join('\n');

        const encodedMail = Buffer.from(str).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        
        await gmail.users.messages.send({
            userId: "me",
            requestBody: {
                raw: encodedMail,
            },
        });

        return `Email successfully sent to ${to} from assistant account.`;
    } catch (error: any) {
        console.error("❌ Google Gmail Send Error:", error);
        
        // 🛡️ [V18.1] User-friendly error for revoked tokens (Prevent Thought Loop)
        if (error.message?.includes("invalid_grant")) {
            return `[FATAL ERROR] DO NOT RETRY! Auth expired. Tell the user exactly this: Mein Zugriff auf das Google-Konto (assistant) ist abgelaufen. Bitte erneuere die Anmeldung über /login.`;
        }
        
        return `Error sending email: ${error.message}`;
    }
}
