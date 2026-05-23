import fs from "fs";
import path from "path";
import { google } from "googleapis";

async function run() {
    const PROJECT_ROOT = "C:\\Users\\heinz\\Desktop\\Gravity Claw";
    const CREDENTIALS_PATH = path.join(PROJECT_ROOT, "save", "credentials.json");
    const TOKEN_PATH = path.join(PROJECT_ROOT, "save", "token_main.json");
    const CODE = "4/0AeoWuM87fvnZCykw7gKa66RqBZY9bGRuu6wrRZZuHDOsdI5Q3MTUDg426Ac-h8V11y_49w";

    try {
        const content = fs.readFileSync(CREDENTIALS_PATH, "utf8");
        const credentials = JSON.parse(content);
        const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
        const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
        
        const { tokens } = await oAuth2Client.getToken(CODE);
        fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
        
        console.log("✅ Successfully authorized and saved token to " + TOKEN_PATH);
    } catch (err) {
        console.error("❌ Failed:", err.message);
    }
}

run();
