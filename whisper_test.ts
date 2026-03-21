import { config } from "./src/config.js";
import fs from "fs";

async function testWhisper() {
    console.log("🧪 Testing Groq Whisper Transcription...");
    
    // Check if we have a sample audio or create a tiny dummy one for testing headers
    // For a real test, one would need a valid .ogg or .mp3
    const testFile = "save/test_audio.ogg";
    if (!fs.existsSync(testFile)) {
        console.error("❌ Test audio file not found at save/test_audio.ogg. Please provide one for a real test.");
        // Create an empty file just to see if the API rejects it with 400 (which means headers/auth are ok)
        // or if it fails otherwise.
        fs.writeFileSync(testFile, Buffer.alloc(100));
    }

    const audioBuffer = fs.readFileSync(testFile);
    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: "audio/ogg" });
    formData.append("file", blob, `audio.ogg`);
    formData.append("model", "whisper-large-v3");
    formData.append("language", "de");

    try {
        const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${config.groqApiKey}`,
            },
            body: formData,
        });

        console.log(`Status: ${res.status} ${res.statusText}`);
        const data = await res.text();
        console.log("Response:", data);
    } catch (err: any) {
        console.error("Fetch Error:", err.message);
    }
}

testWhisper();
