import fs from "fs";
import path from "path";
import { google } from "googleapis";
import { OAuth2Client } from "google-auth-library";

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
        ],
    },
};

/**
 * Get the OAuth2 client configuration
 */
function getOAuth2Client(): OAuth2Client {
    if (!fs.existsSync(CREDENTIALS_PATH)) {
        throw new Error(`Credentials file not found at ${CREDENTIALS_PATH}. Please set up Google API credentials first.`);
    }

    const content = fs.readFileSync(CREDENTIALS_PATH, "utf8");
    const credentials = JSON.parse(content);
    const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
    
    return new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
}

/**
 * Generate the Google auth URL for a specific account
 */
export async function getGoogleAuthUrl(accountType: AccountType): Promise<string> {
    const oAuth2Client = getOAuth2Client();
    const { scopes } = ACCOUNTS[accountType];
    
    return oAuth2Client.generateAuthUrl({
        access_type: "offline",
        scope: scopes,
        prompt: "consent",
    });
}

/**
 * Complete the Google auth flow with the authorization code
 */
export async function finishGoogleAuth(accountType: AccountType, code: string): Promise<void> {
    const oAuth2Client = getOAuth2Client();
    const { tokenPath } = ACCOUNTS[accountType];
    
    const { tokens } = await oAuth2Client.getToken(code);
    oAuth2Client.setCredentials(tokens);
    
    // Save the token to disk
    fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));
    console.log(`✅ [GOOGLE AUTH] Token for ${accountType} saved via Telegram flow.`);
}

/**
 * Verify if a Google token is still valid
 */
export async function verifyGoogleToken(accountType: AccountType): Promise<{ success: boolean; error?: string }> {
    try {
        const oAuth2Client = getOAuth2Client();
        const { tokenPath } = ACCOUNTS[accountType];
        
        if (fs.existsSync(tokenPath)) {
            const tokenData = JSON.parse(fs.readFileSync(tokenPath, "utf8"));
            oAuth2Client.setCredentials(tokenData);
        } else {
            return { success: false, error: "No token file found" };
        }
        
        // Test the token by making a simple API call
        const calendar = google.calendar({ version: "v3", auth: oAuth2Client });
        await calendar.calendarList.list({ maxResults: 1 });
        
        return { success: true };
    } catch (err: any) {
        console.error(`❌ [GOOGLE AUTH] Verification failed for ${accountType}:`, err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Get a Google client for API access
 */
export async function getGoogleClient(accountType: AccountType): Promise<OAuth2Client> {
    const oAuth2Client = getOAuth2Client();
    const { tokenPath } = ACCOUNTS[accountType];
    
    if (fs.existsSync(tokenPath)) {
        const tokenData = JSON.parse(fs.readFileSync(tokenPath, "utf8"));
        oAuth2Client.setCredentials(tokenData);
        
        // Set up auto-refresh
        oAuth2Client.on("tokens", (updatedTokens) => {
            const merged = { ...tokenData, ...updatedTokens };
            fs.writeFileSync(tokenPath, JSON.stringify(merged, null, 2));
        });
        
        return oAuth2Client;
    }
    
    throw new Error(`No token found for ${accountType}. Please use /login first.`);
}