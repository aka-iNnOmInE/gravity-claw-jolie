import express from "express";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import fs from "fs";
import { transcribeAudio, generateAudio } from "./llm.js";
import { runAgent } from "./agent.js";
import { config } from "./config.js";
import { globalUserSettings, saveSettings } from "./settings.js";
import { dashEvents } from "./dash-events.js";
import { modelsManager } from "./models_manager.js";
import { processInteraction, modelHistory } from "./orchestrator.js";
import { MaintenanceManager } from "./maintenance_manager.js";
import { TelegramClient } from "telegram";
import { diagnostics } from "./diagnostics.js";
import { getOpenRouterAnalytics } from "./tools/manage-models.js";
import { activityManager } from "./activity_manager.js";
import { IntelligenceManager } from "./intelligence_manager.js";
import { PermissionManager } from "./permission_manager.js";
import { syncSessionUsage, setQuotaTimer, resetQuotaUsage } from "./token_tracker.js";

// Helper to load scouting ratings for dashboard
function loadScoutingRatings(): any {
    const ratingsPath = path.join(process.cwd(), "save", "audit", "model_ratings.json");
    if (fs.existsSync(ratingsPath)) {
        return JSON.parse(fs.readFileSync(ratingsPath, "utf-8"));
    }
    return {};
}

let ioServer: Server | null = null;
let activeServer: http.Server | null = null;

// The emitDashUpdate now happens via dashEvents.on elsewhere or we can keep the helper 
// but it's better to just use the one from dash-events.ts everywhere.
// For backward compatibility within this file if needed:
export function emitDashUpdate(data: any) {
    if (ioServer) ioServer.emit("dash_update", data);
}

export function startWebServer(client: TelegramClient) {
    const app = express();
    const server = http.createServer(app);
    ioServer = new Server(server);
    const io = ioServer;

    const PORT = Number(process.env.PORT) || 3000;
    const PUBLIC_DIR = path.join(process.cwd(), "public");
    console.log(`\n📂 [WEB] Serving static files from: ${PUBLIC_DIR}`);
    
    // 🧠 Intelligence Hub: Fallback logic for documentation links
    // This allows requests for .md files to resolve to the correct directory automatically.
    const auditDir = path.join(process.cwd(), "save", "audit");
    const skillsDir = path.join(process.cwd(), ".agents", "skills");
    
    app.use((req, res, next) => {
        const lowerPath = req.path.toLowerCase();
        if (lowerPath.endsWith(".md")) {
            const fileName = path.basename(req.path);
            
            // Priority: 1. save/audit, 2. .agents/skills, 3. root, 4. save/wiki
            const locations = [
                path.join(auditDir, fileName),
                path.join(skillsDir, fileName),
                path.join(process.cwd(), fileName),
                path.join(process.cwd(), "save", "wiki", fileName)
            ];

            for (const loc of locations) {
                if (fs.existsSync(loc)) {
                    console.log(`📡 [SERVER] Routing docs request: ${req.path} -> ${loc}`);
                    return res.sendFile(loc);
                }
            }

            console.warn(`⚠️ [SERVER] Docs request failed: ${req.path} (No matching file found)`);
        }
        next();
    });

    app.use(express.static(PUBLIC_DIR));

    app.use("/docs/audit", (req, res, next) => {
        if (req.path.endsWith(".md") || req.path.endsWith(".html")) return next();
        res.status(403).send("Access Denied");
    }, express.static(auditDir));
    
    app.use("/docs/skills", (req, res, next) => {
        if (req.path.endsWith(".md")) return next();
        res.status(403).send("Access Denied");
    }, express.static(path.join(process.cwd(), ".agents", "skills")));
    
    app.use("/docs/root", (req, res, next) => {
        const allowedExtensions = [".md", ".html"];
        if (allowedExtensions.some(ext => req.path.endsWith(ext))) return next();
        res.status(403).send("Access Denied");
    }, express.static(process.cwd()));
    
    app.use("/docs/wiki", (req, res, next) => {
        if (req.path.endsWith(".md")) return next();
        res.status(403).send("Access Denied");
    }, express.static(path.join(process.cwd(), "save", "wiki")));
    
    // Listen to internal dashboard events and broadcast to web clients
    dashEvents.on("dash_update", (data) => {
        if (ioServer) ioServer.emit("dash_update", data);
    });

    // Listen for scouting updates and broadcast to web clients
    dashEvents.on("scouting_update", (data) => {
        if (ioServer) ioServer.emit("scouting_sync", data);
    });

    app.get("/health", (req, res) => {
        if (!client || !client.connected) {
            return res.status(503).send("Telegram Disconnected");
        }
        res.status(200).send("OK");
    });

    app.get("/api/dash-status", (req, res) => {
        const data = MaintenanceManager.getInstance().getLastDashData();
        res.json(data || { error: "No data yet" });
    });

    io.on("connection", async (socket: any) => {
        console.log("🌐 [WEB] New client connected");
        
        // 🧱 Initialize Socket Data (v7.2 Hotfix)
        socket.data = { activeRequestId: 0 };

        socket.emit("system_status", { 
            telegramOnline: client && client.connected 
        });

        // Emit initial settings
        const uid = Object.keys(globalUserSettings)[0] as unknown as number;
        if (uid && globalUserSettings[uid]) {
            socket.emit("budget_sync", {
                input: globalUserSettings[uid].maxInputPrice,
                output: globalUserSettings[uid].maxOutputPrice,
                syncEnabled: globalUserSettings[uid].telegramSyncEnabled,
                budgetLocked: globalUserSettings[uid].budgetLocked,
                magicModeEnabled: globalUserSettings[uid].magicModeEnabled,
                backgroundScoutingEnabled: globalUserSettings[uid].backgroundScoutingEnabled,
                userId: uid
            });
        }

        // Emit initial activity data
        socket.emit("activity_sync", { data: activityManager.get24hActivity() });

        // Emit initial scouting intelligence
        try {
            const scoutingData = loadScoutingRatings();
            socket.emit("scouting_sync", scoutingData);
        } catch (e) { /* ratings file may not exist yet */ }

        // Emit initial model history
        socket.emit("dash_update", { modelHistory });

        // 🛡️ Permission Hub Sync
        socket.emit("permission_sync", PermissionManager.getInstance().getConfig());
        
        // 🛡️ [V8.0] Smart-Rule Sync
        const { ApprovalManager } = await import('./approval_manager.js');
        socket.emit("smart_rule_sync", { rules: ApprovalManager.getInstance().getRules() });

        // 🚀 Fix: Immediate Dashboard Sync for new connections
        const lastData = MaintenanceManager.getInstance().getLastDashData();
        if (lastData) {
            socket.emit("dash_update", lastData);
        }

        // 🧠 Intelligence Hub Sync
        IntelligenceManager.getInstance().refreshIndex().then(docs => {
            console.log(`📡 [WEB] Sending ${docs.length} intel documents to client ${socket.id}`);
            socket.emit("intel_sync", { docs });
            // Also emit for Audits tab (only Strategic & Audits docs)
            const audits = docs.filter(d => d.category === "Strategy & Audits" || d.category === "Session Journals");
            socket.emit("audit_sync", { docs: audits });
        }).catch(err => {
            console.error("❌ [WEB] Failed to sync Intelligence Hub:", err);
        });
        
        // 💰 Token Usage Sync & Handlers
        socket.on("set_quota_timer", (data: { group: string, duration: string }) => {
            console.log(`📡 [WEB] Setting ${data.group} timer to ${data.duration}`);
            setQuotaTimer(data.group, data.duration);
        });

        socket.on("reset_quota_usage", (data: { group: string }) => {
            console.log(`📡 [WEB] Resetting usage for group: ${data.group}`);
            resetQuotaUsage(data.group);
        });

        syncSessionUsage();
        
        socket.on("request_intel", () => {
            console.log(`📥 [WEB] Client ${socket.id} requested manual intel sync.`);
            IntelligenceManager.getInstance().refreshIndex().then(docs => {
                socket.emit("intel_sync", { docs });
            });
        });

        socket.on("chat_input", async (data: { text: string }) => {
            // 🛡️ Fix #10: Input validation
            if (!data.text || typeof data.text !== "string" || data.text.trim().length === 0) {
                socket.emit("error", { message: "Empty message." });
                return;
            }
            if (data.text.length > 10000) {
                socket.emit("error", { message: "Message too long (max 10.000 characters)." });
                return;
            }
            const sanitizedText = data.text.trim();
            console.log(`💬 [WEB] Received chat input: "${sanitizedText.slice(0, 50)}..."`);
            
            const reqId = ++socket.data.activeRequestId;

            try {
                const primaryUserId = Array.from(config.allowedUserIds)[0] || 0;
                const settings = globalUserSettings[primaryUserId];
                
                // 1. Process via Unified Orchestrator
                const agentResponse = await processInteraction({
                    chatId: primaryUserId,
                    userId: primaryUserId,
                    userName: "Web User",
                    text: data.text,
                    source: "web",
                    client
                });

                // 2. Check if aborted
                if (reqId !== socket.data.activeRequestId) {
                    console.log(`🛑 [WEB] Chat response suppressed (aborted by user).`);
                    return;
                }

                // 3. Emit response to Dashboard
                socket.emit("agent_response", {
                    text: agentResponse.text,
                    modelId: agentResponse.modelId,
                    speech: agentResponse.speech
                });

            } catch (error: any) {
                console.error("❌ [WEB] Chat error:", error);
                if (reqId === socket.data.activeRequestId) {
                    socket.emit("error", { message: error.message });
                }
            }
        });

        socket.on("abort_agent", () => {
            if (socket.data) {
                socket.data.activeRequestId++;
            }
            console.log("🛑 [WEB] Received abort signal from client. Current operations canceled.");
        });

        socket.on("toggle_telegram_sync", (data: { enabled: boolean }) => {
            const uid = Object.keys(globalUserSettings)[0] as unknown as number;
            if (uid) {
                if (!globalUserSettings[uid]) globalUserSettings[uid] = { ttsEnabled: true };
                globalUserSettings[uid].telegramSyncEnabled = data.enabled;
                saveSettings();
                console.log(`🔄 Telegram Sync ${data.enabled ? 'Enabled' : 'Disabled'} for user ${uid}`);
            }
        });
        socket.on("toggle_budget_lock", (data: { locked: boolean }) => {
            const uid = Object.keys(globalUserSettings)[0] as unknown as number;
            if (uid && globalUserSettings[uid]) {
                globalUserSettings[uid].budgetLocked = data.locked;
                saveSettings();
                console.log(`🔒 Budget Lock ${data.locked ? 'Active' : 'Inactive'} for user ${uid}`);
            }
        });

        socket.on("toggle_magic_mode", (data: { enabled: boolean }) => {
            const uid = Object.keys(globalUserSettings)[0] as unknown as number;
            if (uid) {
                if (!globalUserSettings[uid]) globalUserSettings[uid] = { ttsEnabled: true };
                globalUserSettings[uid].magicModeEnabled = data.enabled;
                saveSettings();
                console.log(`✨ Magic Mode ${data.enabled ? 'Enabled' : 'Disabled'} for user ${uid}`);
                
                // Sync to all clients
                io.emit("budget_sync", { magicModeEnabled: data.enabled });
            }
        });
        
        socket.on("toggle_background_scouting", (data: { enabled: boolean }) => {
            const uid = Object.keys(globalUserSettings)[0] as unknown as number;
            if (uid) {
                if (!globalUserSettings[uid]) globalUserSettings[uid] = { ttsEnabled: true };
                globalUserSettings[uid].backgroundScoutingEnabled = data.enabled;
                saveSettings();
                console.log(`📡 Background Scouting ${data.enabled ? 'Enabled' : 'Disabled'} for user ${uid}`);
                
                // Sync to all clients
                io.emit("budget_sync", { backgroundScoutingEnabled: data.enabled });
            }
        });

        // 🛡️ [PERMISSION HUB] WebSocket Handlers
        socket.on("update_zone_permission", (data: { zoneId: string; level: 'locked' | 'manual' | 'auto' }) => {
            console.log(`🛡️ [SECURITY] Updating Zone ${data.zoneId} to ${data.level}`);
            PermissionManager.getInstance().updateZoneLevel(data.zoneId, data.level);
            // Sync back to all clients
            io.emit("permission_sync", PermissionManager.getInstance().getConfig());
        });

        socket.on("update_tool_permission", (data: { toolName: string; level: 'locked' | 'manual' | 'auto' }) => {
            console.log(`🛡️ [SECURITY] Updating Tool ${data.toolName} to ${data.level}`);
            PermissionManager.getInstance().updateToolLevel(data.toolName, data.level);
            // Sync back to all clients
            io.emit("permission_sync", PermissionManager.getInstance().getConfig());
        });

        // 🛡️ [V8.0] Smart-Rule Handlers
        socket.on("update_smart_rule", (data: { tool: string; entityId: string; updates: any }) => {
            console.log(`🛡️ [SECURITY] Updating Smart-Rule: ${data.tool}:${data.entityId}`);
            const approvals = (global as any).ApprovalManager?.getInstance() || require('./approval_manager.js').ApprovalManager.getInstance();
            approvals.updateRule(data.tool, data.entityId, data.updates);
            io.emit("smart_rule_sync", { rules: approvals.getRules() });
        });

        // 🛡️ [V9.0] Sovereign Unified Matrix Global Save Handler
        socket.on("apply_sovereign_updates", (data: { changes: any }) => {
            console.log(`🛡️ [SECURITY] Global Sovereign Save: ${Object.keys(data.changes).length} changes.`);
            const approvals = (global as any).ApprovalManager?.getInstance() || require('./approval_manager.js').ApprovalManager.getInstance();
            const permissions = (global as any).PermissionManager?.getInstance() || require('./permission_manager.js').PermissionManager.getInstance();

            for (const [id, updates] of Object.entries(data.changes)) {
                if (id.startsWith('zone_')) {
                    // Zone Update logic (maps to Zone 0, 1, 2, 3)
                    // For now we keep the existing zone structure and update its global level if needed
                    // or just log the granular operation block.
                } else {
                    const [tool, entityId] = id.split(':');
                    approvals.updateRule(tool, entityId, updates);
                }
            }
            
            // Sync all clients
            io.emit("smart_rule_sync", { rules: approvals.getRules() });
            io.emit("dash_notify", { 
                type: 'success', 
                message: 'Sovereign Matrix erfolgreich gespeichert.',
                icon: '🛡️'
            });
        });

        socket.on("revoke_smart_rule", (data: { tool: string; entityId: string }) => {
            console.log(`🛡️ [SECURITY] Revoking Smart-Rule: ${data.tool}:${data.entityId}`);
            const approvals = (global as any).ApprovalManager?.getInstance() || require('./approval_manager.js').ApprovalManager.getInstance();
            approvals.revokeRule(data.tool, data.entityId);
            io.emit("smart_rule_sync", { rules: approvals.getRules() });
        });


        socket.on("set_budget", (data: { input: number; output: number; userId?: number }) => {
            if (data.input < 0 || data.output < 0) return;
            const uid = data.userId || (Object.keys(globalUserSettings)[0] as unknown as number);
            
            console.log(`💰 [ECONOMY] Setting budget for user ${uid}: $${data.input} / $${data.output}`);
            
            if (!globalUserSettings[uid]) globalUserSettings[uid] = { ttsEnabled: true };
            globalUserSettings[uid].maxInputPrice = data.input;
            globalUserSettings[uid].maxOutputPrice = data.output;
            globalUserSettings[uid].budgetLocked = true;
            saveSettings();
            
            const bestModel = modelsManager.getBestModel({ userId: uid });
            const modelInfo = bestModel ? modelsManager.getModelInfo(bestModel) : null;
            
            // 🔄 Immediate Sync to all clients
            io.emit("budget_sync", { 
                input: data.input, 
                output: data.output, 
                budgetLocked: true 
            });

            io.emit("dash_update", {
                credits: modelsManager.getCredits(),
                activeModel: bestModel || "None",
                activeModelPrices: modelInfo ? { input: modelInfo.inputPrice || 0, output: modelInfo.outputPrice || 0 } : { input: 0, output: 0 },
                scoutingMatrix: MaintenanceManager.getInstance().getScoutingMatrix()
            });
        });

        let _serverActiveRequestIdCounter = 0; // Initialize counter for this socket
        socket.data = socket.data || {};
        socket.data.activeRequestId = 0;

        socket.on("voice_input", async (data: { audio: string; format: string }) => {
            console.log(`🎙️ [WEB] Received voice input (${data.format}, ${Math.round(data.audio.length / 1024)} KB)`);
            const reqId = ++socket.data.activeRequestId;
            try {
                const text = await transcribeAudio(data.audio, data.format);
                
                if (reqId !== socket.data.activeRequestId) return; // check abortion
                
                socket.emit("transcription", { text });
                if (!text) return;

                const primaryUserId = Array.from(config.allowedUserIds)[0] || 0;
                const agentResponse = await processInteraction({
                    chatId: primaryUserId,
                    userId: primaryUserId,
                    userName: "Web User (Voice)",
                    text: text,
                    source: "web",
                    client
                });

                if (reqId !== socket.data.activeRequestId) return; // check abortion

                const speechText = agentResponse.speech || agentResponse.text;
                const audioBuffer = await generateAudio(speechText);
                
                if (reqId !== socket.data.activeRequestId) return; // check abortion

                socket.emit("agent_response", {
                    text: agentResponse.text,
                    audio: audioBuffer.toString("base64"),
                    modelId: agentResponse.modelId
                });
            } catch (error: any) {
                console.error("❌ [WEB] Voice error:", error);
                if (reqId === socket.data.activeRequestId) {
                    socket.emit("error", { message: "Spracherkennung oder Verarbeitung fehlgeschlagen." });
                }
            }
        });

        // 🔧 Layout Persistence
        socket.on("save_layout", (data: { layout: any }) => {
            const layoutPath = path.join(process.cwd(), "save", "layout.json");
            try {
                fs.writeFileSync(layoutPath, JSON.stringify(data.layout, null, 2));
                console.log("💾 [LAYOUT] Dashboard arrangement saved to disk.");
            } catch (e) {
                console.error("❌ [LAYOUT] Failed to save layout:", e);
            }
        });

        const layoutPath = path.join(process.cwd(), "save", "layout.json");
        if (fs.existsSync(layoutPath)) {
            try {
                const layout = JSON.parse(fs.readFileSync(layoutPath, "utf-8"));
                socket.emit("layout_sync", { layout });
            } catch (e) { /* ignore */ }
        }
    });

    // 4. Start/Update Maintenance Manager with IO server
    MaintenanceManager.getInstance().start(client, io);

    // 5. Periodic Activity Refresh (Every 10 min)
    setInterval(() => {
        if (ioServer) ioServer.emit("activity_sync", { data: activityManager.get24hActivity() });
    }, 10 * 60 * 1000);

    server.on("error", (err: any) => {
        if (err.code === "EADDRINUSE") {
            const retryCount = (server as any)._retryCount || 0;
            if (retryCount < 3) {
                (server as any)._retryCount = retryCount + 1;
                console.warn(`\n⚠️ [WEB] Port ${PORT} busy. Retry ${retryCount + 1}/3 in 2s...`);
                setTimeout(() => {
                    server.close();
                    server.listen(PORT);
                }, 2000);
            } else {
                console.error(`\n❌ [WEB] FATAL: Port ${PORT} still in use after 3 retries.`);
                diagnostics.handleFatalError("web-server-port-conflict", err);
            }
        } else {
            console.error("❌ [WEB] Server error:", err);
            diagnostics.handleFatalError("web-server-error", err);
        }
    });

    server.listen(PORT, () => {
        activeServer = server;
        console.log(`\n🚀 [WEB] Interface is running at http://localhost:${PORT}`);
    });
}

/**
 * Gracefully stops the web server and releases the port.
 */
export async function stopWebServer() {
    if (activeServer) {
        console.log("🛑 [WEB] Stopping server and releasing port...");
        return new Promise<void>((resolve) => {
            activeServer?.close(() => {
                activeServer = null;
                resolve();
            });
        });
    }
}
