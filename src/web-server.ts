import express from "express";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import { transcribeAudio, generateAudio } from "./llm.js";
import { runAgent } from "./agent.js";
import { client } from "./bot.js";
import { logInteraction } from "./logger.js";
import { config } from "./config.js";

export function startWebServer() {
    const app = express();
    const server = http.createServer(app);
    const io = new Server(server);

    const PORT = 3000;
    const PUBLIC_DIR = path.join(process.cwd(), "public");

    app.use(express.static(PUBLIC_DIR));
    
    // 💓 Health-Check Endpoint for Watchdog
    // 💓 Health-Check Endpoint for Watchdog (Checks local + Telegram)
    app.get("/health", (req, res) => {
        if (!client || !client.connected) {
            console.warn("  🏥 Health-Check: Telegram Disconnected");
            return res.status(503).send("Telegram Disconnected");
        }
        // console.log("  🏥 Health-Check: OK"); // Keep it silent unless debugging
        res.status(200).send("OK");
    });

    io.on("connection", (socket) => {
        console.log("🌐 [WEB] New client connected");

        // Send initial state
        socket.emit("system_status", { 
            telegramOnline: client && client.connected 
        });

        socket.on("voice_input", async (data: { audio: string; format: string }) => {
            console.log("🎙️ [WEB] Received voice input");
            
            try {
                // 1. Transcribe
                const text = await transcribeAudio(data.audio, data.format);
                socket.emit("transcription", { text });

                if (!text) return;

                const primaryUserId = Array.from(config.allowedUserIds)[0] || 0;
                logInteraction({
                    userId: primaryUserId,
                    userName: "Web User",
                    role: "user",
                    text: `[Web Voice] ${text}`,
                });

                // 2. Run agent
                const agentResponse = await runAgent(primaryUserId, text);

                logInteraction({
                    userId: primaryUserId,
                    userName: "Web User",
                    role: "assistant",
                    text: agentResponse.text,
                    modelId: agentResponse.modelId,
                });

                // 3. Generate Audio for response (use speech-version if available)
                const speechText = agentResponse.speech || agentResponse.text;
                const audioBuffer = await generateAudio(speechText);
                const audioBase64 = audioBuffer.toString("base64");

                // 4. Send back as text + audio
                socket.emit("agent_response", {
                    text: agentResponse.text,
                    audio: audioBase64,
                    modelId: agentResponse.modelId,
                    speech: agentResponse.speech
                });

            } catch (error: any) {
                console.error("❌ [WEB] Processing error:", error);
                socket.emit("error", { message: error.message });
            }
        });

        socket.on("disconnect", () => {
            console.log("🌐 [WEB] Client disconnected");
        });
    });

    server.listen(PORT, () => {
        console.log(`\n🚀 [WEB] Interface is running at http://localhost:${PORT}`);
        console.log(`📡 [WEB] Ready for live voice interaction!\n`);
    });

    // 📡 Broadcast Telegram status to all clients periodically
    setInterval(() => {
        io.emit("system_status", { 
            telegramOnline: client && client.connected 
        });
    }, 5000);
}
