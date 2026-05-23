import fs from "fs";
import path from "path";
import { google } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import input from "input";

// --- Configuration ---
const CREDENTIALS_PATH = path.join(process.cwd(), "save", "credentials.json");

type AccountType = "main" | "assistant";

interface AccountConfig {
    tokenPath: string;
    scopes: string[];
}

const ACCOUNTS: Record<AccountType, AccountConfig> = {
    main: {
        tokenPath: path.join(process.cwd(), "save", "token_main.json"),
        scopes: [
            "https://www.googleapis.com/auth/calendar.readonly",
            "https://www.googleapis.com/auth/gmail.readonly"
        ],
    },
    assistant: {
        tokenPath: path.join(process.cwd(), "save", "token_assistant.json"),
        scopes: [
            "https://www.googleapis.com/auth/calendar",
            "https://www.googleapis.com/auth/gmail.modify"
            // Note: We avoid 'https://mail.google.com/' or delete scopes as requested
        ],
    },
};

/**
 * Loads or authorized a client for a specific account.
 */
export async function getGoogleClient(accountType: AccountType): Promise<OAuth2Client> {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        console.error(`❌ [GOOGLE AUTH] Credentials file missing: ${CREDENTIALS_PATH}`);
        throw new Error(`Credentials file not found at ${CREDENTIALS_PATH}. Please follow the implementation plan to create it.`);
    }

    const content = fs.readFileSync(CREDENTIALS_PATH, "utf8");
    const credentials = JSON.parse(content);
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

    const { tokenPath, scopes } = ACCOUNTS[accountType];

    if (fs.existsSync(tokenPath)) {
        console.log(`📡 [GOOGLE AUTH] Loading existing token for: ${accountType}`);
        const tokenData = fs.readFileSync(tokenPath, "utf8");
        const tokens = JSON.parse(tokenData);
        oAuth2Client.setCredentials(tokens);

        // 🛡️ [V8.2] Auto-Sync: Ensure periodic refreshes are persisted to disk
        oAuth2Client.on("tokens", (updatedTokens) => {
            console.log(`💾 [GOOGLE AUTH] Syncing refreshed tokens for ${accountType} to disk.`);
            // Merge updated tokens with existing ones to maintain the refresh_token
            const merged = { ...tokens, ...updatedTokens };
            fs.writeFileSync(tokenPath, JSON.stringify(merged, null, 2));
        });

        return oAuth2Client;
    }

    console.warn(`⚠️ [GOOGLE AUTH] No token found for ${accountType}. Starting interactive flow...`);

    // Interactive flow if no token exists
    return await authorizeInteractive(oAuth2Client, accountType, scopes, tokenPath);
}

async function authorizeInteractive(
    oAuth2Client: OAuth2Client,
    accountType: AccountType,
    scopes: string[],
    tokenPath: string
): Promise<OAuth2Client> {
    const authUrl = oAuth2Client.generateAuthUrl({
        access_type: "offline",
        scope: scopes,
        prompt: "consent",
    });

    console.log(`\n🔑 [GOOGLE AUTH] Authorization required for account: ${accountType.toUpperCase()}`);
    console.log(`🌍 Please visit this URL in your browser:\n${authUrl}\n`);

    const code = await input.text("📩 Enter the authorization code from that page: ");
    const { tokens } = await oAuth2Client.getToken(code);
    oAuth2Client.setCredentials(tokens);

    // Save the token for future use
    fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));
    console.log(`✅ Token stored to ${tokenPath}\n`);

    return oAuth2Client;
}

/**
 * Helper to get Calendar or Gmail API instances
 */
export async function getCalendarApi(accountType: AccountType) {
    const auth = await getGoogleClient(accountType);
    return google.calendar({ version: "v3", auth });
}

export async function getGmailApi(accountType: AccountType) {
    const auth = await getGoogleClient(accountType);
    return google.gmail({ version: "v1", auth });
}

/**
 * 🔑 [V18.1] Non-blocking Auth Flow for Telegram
 */
export async function getGoogleAuthUrl(accountType: AccountType): Promise<string> {
    const content = fs.readFileSync(CREDENTIALS_PATH, "utf8");
    const credentials = JSON.parse(content);
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
    
    const { scopes } = ACCOUNTS[accountType];
    return oAuth2Client.generateAuthUrl({
        access_type: "offline",
        scope: scopes,
        prompt: "consent",
    });
}

export async function finishGoogleAuth(accountType: AccountType, code: string): Promise<void> {
    const content = fs.readFileSync(CREDENTIALS_PATH, "utf8");
    const credentials = JSON.parse(content);
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
    
    const { tokenPath } = ACCOUNTS[accountType];
    const { tokens } = await oAuth2Client.getToken(code);
    
    fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));
    console.log(`✅ [GOOGLE AUTH] Token for ${accountType} saved via Telegram flow.`);
}

/**
 * 🩺 [V8.2] Pro-actively verify if the Google token is still valid.
 */
export async function verifyGoogleToken(accountType: AccountType): Promise<{ success: boolean; error?: string }> {
    try {
        const auth = await getGoogleClient(accountType);
        // Simple call to check validity (e.g., getting user info or just listing calendars)
        const calendar = google.calendar({ version: "v3", auth });
        await calendar.calendarList.list({ maxResults: 1 });
        return { success: true };
    } catch (err: any) {
        console.error(`❌ [GOOGLE AUTH] Verification failed for ${accountType}:`, err.message);
        return { success: false, error: err.message };
    }
}
