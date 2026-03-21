import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const token = process.env.TELEGRAM_BOT_TOKEN;

async function checkBotAPI() {
    if (!token) {
        console.log("No TELEGRAM_BOT_TOKEN found in .env");
        return;
    }
    
    try {
        console.log(`Checking Bot API for token: ${token.substring(0, 10)}...`);
        const response = await axios.get(`https://api.telegram.org/bot${token}/getUpdates`);
        console.log("Bot API Updates:");
        console.log(JSON.stringify(response.data, null, 2));
    } catch (e: any) {
        console.error("Error calling Bot API:", e.message);
    }
}

checkBotAPI();
