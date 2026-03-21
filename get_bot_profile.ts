import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const token = process.env.TELEGRAM_BOT_TOKEN;

async function getBotName() {
    if (!token) return;
    try {
        const response = await axios.get(`https://api.telegram.org/bot${token}/getMe`);
        console.log("Bot API Profile:");
        console.log(JSON.stringify(response.data, null, 2));
    } catch (e: any) {
        console.error("Error:", e.message);
    }
}

getBotName();
