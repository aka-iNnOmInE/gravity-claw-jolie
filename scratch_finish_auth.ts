import { finishGoogleAuth } from "./src/google-auth.js";

async function run() {
    const code = "4/0AeoWuM87fvnZCykw7gKa66RqBZY9bGRuu6wrRZZuHDOsdI5Q3MTUDg426Ac-h8V11y_49w";
    try {
        await finishGoogleAuth("main", code);
        console.log("✅ Google Auth finished successfully for main account.");
    } catch (err) {
        console.error("❌ Failed to finish Google Auth:", err.message);
    }
}

run();
