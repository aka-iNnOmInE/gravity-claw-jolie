/**
 * 🪐 Gravity Claw Dashboard — app.js (Tabula Rasa v3.0)
 * 
 * Socket.IO Event-Handler und Dashboard-Logik.
 * Keine GridStack-Abhängigkeit für Layout — reines CSS Grid.
 */

// ═══════════════════════════════════════════════════════════════════════════
// Socket.IO Connection
// ═══════════════════════════════════════════════════════════════════════════

const socket = io();
let isConnected = false;

socket.on("connect", () => {
    isConnected = true;
    setConnectionStatus(true);
    console.log("🌐 Dashboard verbunden");
});

socket.on("disconnect", () => {
    isConnected = false;
    setConnectionStatus(false);
    console.log("🔴 Dashboard getrennt");
});

function setConnectionStatus(online) {
    const dot = document.getElementById("conn-dot");
    const label = document.getElementById("conn-status");
    if (dot) {
        dot.className = "status-dot " + (online ? "green" : "red");
    }
    if (label) {
        label.textContent = online ? "Online" : "Offline";
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Navigation
// ═══════════════════════════════════════════════════════════════════════════

document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        // Deactivate all
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".view-container").forEach(v => v.classList.remove("active"));
        // Activate selected
        btn.classList.add("active");
        const viewId = btn.getAttribute("data-view");
        const view = document.getElementById(viewId);
        if (view) view.classList.add("active");
        
        // Speichere den aktiven Tab
        localStorage.setItem("gravity_claw_active_tab", viewId);
    });
});

// ═══════════════════════════════════════════════════════════════════════════
// Main Dashboard Update Handler
// ═══════════════════════════════════════════════════════════════════════════

socket.on("dash_update", (data) => {
    // ─── Task & Status ───────────────────────────────────────────────────
    if (data.task) setText("dash-task", data.task);
    if (data.checkpoint) setText("dash-checkpoint", data.checkpoint);

    // ─── Manager Dashboard ───────────────────────────────────────────────
    if (data.memory !== undefined) {
        const pct = typeof data.memory === "number" ? Math.round(data.memory * 10) / 10 : 0;
        const el = document.getElementById("memory-val");
        if (el) {
            el.textContent = pct + "%";
            el.className = "stat-value " + getMemoryColor(pct);
        }
    }
    if (data.loopLag !== undefined) {
        const el = document.getElementById("lag-val");
        if (el) {
            el.textContent = data.loopLag + "ms";
            el.className = "stat-value " + (data.loopLag > 2000 ? "red" : data.loopLag > 500 ? "amber" : "cyan");
        }
    }
    if (data.step !== undefined || data.max_steps !== undefined) {
        const step = data.step || 0;
        const max = data.max_steps || 100;
        setText("step-val", step + " / " + max);
        const bar = document.getElementById("step-bar");
        if (bar) {
            const pct = Math.min(100, (step / max) * 100);
            bar.style.width = pct + "%";
            bar.style.background = pct > 80 ? "var(--accent-red)" : pct > 50 ? "var(--accent-amber)" : "var(--accent-teal)";
        }
    }

    // ─── Health ──────────────────────────────────────────────────────────
    if (data.latency !== undefined) {
        const el = document.getElementById("latency-val");
        const dot = document.getElementById("latency-dot");
        if (el) {
            if (data.latency < 0) {
                el.textContent = "Offline";
                el.className = "stat-value red";
                if (dot) dot.className = "status-dot red";
            } else {
                el.textContent = data.latency + "ms";
                const color = data.latency < 150 ? "green" : data.latency < 500 ? "amber" : "red";
                el.className = "stat-value " + color;
                if (dot) dot.className = "status-dot " + color;
            }
        }
    }
    if (data.uptime !== undefined) {
        setText("uptime-val", formatUptime(data.uptime));
    }
    if (data.dbStatus !== undefined) {
        const el = document.getElementById("db-val");
        const dot = document.getElementById("db-dot");
        if (el) {
            el.textContent = data.dbStatus;
            const isOk = data.dbStatus === "Connected" || data.dbStatus === "OK";
            el.className = "stat-value " + (isOk ? "green" : "red");
            if (dot) dot.className = "status-dot " + (isOk ? "green" : "red");
        }
    }
    if (data.integrity !== undefined) setText("integrity-status", data.integrity);
    if (data.guardianStatus !== undefined) {
        const el = document.getElementById("guardian-val");
        if (el) {
            el.textContent = data.guardianStatus;
            const color = data.guardianStatus === "Active" ? "green" : data.guardianStatus === "Stale" ? "amber" : "red";
            el.className = "stat-value " + color;
        }
        // Also update Security view
        setText("sec-guardian-status", data.guardianStatus);
    }

    // ─── Economy ─────────────────────────────────────────────────────────
    if (data.credits !== undefined) {
        setText("credits-value", "$" + (typeof data.credits === "number" ? data.credits.toFixed(4) : data.credits));
    }
    if (data.activeModel) {
        setText("active-model-name", data.activeModel);
        if (window._activeModel !== data.activeModel) {
            window._activeModel = data.activeModel;
            // Trigger UI re-render for matrix highlight
            if (window._scoutingRatings) renderScoutingMatrix(window._scoutingRatings);
        }
    }
    if (data.activeModelPrices) {
        setText("active-in-price", data.activeModelPrices.input?.toFixed(2) || "0");
        setText("active-out-price", data.activeModelPrices.output?.toFixed(2) || "0");
    }

    // ─── Skills ──────────────────────────────────────────────────────────
    if (data.skills) {
        const container = document.getElementById("skills-list");
        if (container) {
            container.innerHTML = data.skills.map(s =>
                `<span class="skill-pill">${s.replace('.md', '')}</span>`
            ).join("");
        }
    }

    // ─── Cron Tasks ──────────────────────────────────────────────────────
    if (data.cronTasks) {
        const container = document.getElementById("cron-list");
        if (container) {
            if (data.cronTasks.length === 0) {
                container.innerHTML = '<span style="color:var(--text-muted)">Keine aktiven Tasks</span>';
            } else {
                container.innerHTML = data.cronTasks.map(t =>
                    `<div class="stat-row">
                        <span class="stat-label">${t.name}</span>
                        <span class="stat-value" style="font-size: 12px; font-family:var(--font-mono)">${t.cron_expr}</span>
                    </div>`
                ).join("");
            }
        }
    }

    // ─── Model Quotas ────────────────────────────────────────────────────
    if (data.modelQuotas) {
        renderQuotas(data.modelQuotas);
    }

    // ─── Chat Message ────────────────────────────────────────────────────
    if (data.chatMessage) {
        appendChatMessage(data.chatMessage);
    }

    // ─── Model History ───────────────────────────────────────────────────
    if (data.modelHistory) {
        // Could be displayed in a widget if desired
    }

    // ─── Newsletter Safety ───────────────────────────────────────────────
    if (data.newsletterSafety) {
        // Could be displayed in Security view
    }

    // ─── Heartbeat ───────────────────────────────────────────────────────
    if (data.heartbeat) {
        renderHeartbeat(data.heartbeat);
    }

    // ─── System Message ──────────────────────────────────────────────────
    if (data.systemMessage) {
        console.log("📢 System:", data.systemMessage);
    }
});
socket.on("scouting_sync", (ratings) => {
    if (!ratings) return;
    window._scoutingRatings = ratings;
    renderScoutingMatrix(ratings);
});

function renderScoutingMatrix(ratings) {
    const root = document.getElementById("scouting-matrix-root");
    if (!root) return;
    
    // Sort into pools
    const freeModels = [];
    const limitModels = [];
    const premiumModels = [];
    
    for (const id in ratings) {
        const r = ratings[id];
        // Calculate an overall score for sorting the "overall" category
        const s = r.categoryScores || {};
        r.overallScore = ((s.logic || 0) + (s.creative || 0) + (s.summarization || 0)) / 3;

        // Categorize by ID heuristics
        const lowerId = id.toLowerCase();
        if (lowerId.includes(":free")) {
            freeModels.push(r);
        } else if (lowerId.includes("opus") || lowerId.includes("gpt-4") || lowerId.includes("sonnet") || lowerId.includes("qwen-max") || lowerId.includes("llama-3.3-70b") || lowerId.includes("large")) {
            premiumModels.push(r);
        } else {
            // Everything else falls into 'limit/cheap'
            limitModels.push(r);
        }
    }

    // Helper to find top 3 champions in a specific category
    const getTop3 = (pool, cat) => {
        let valid = pool.filter(m => m.successRate >= 0.2); // Must have basic reliability
        valid.sort((a, b) => {
            let scoreA = cat === "overall" ? a.overallScore : (a.categoryScores ? (a.categoryScores[cat] || 0) : 0);
            let scoreB = cat === "overall" ? b.overallScore : (b.categoryScores ? (b.categoryScores[cat] || 0) : 0);
            return scoreB - scoreA;
        });
        return valid.slice(0, 3);
    };

    const categories = [
        { id: "overall", emoji: "🏆", name: "Gesamt (Top)" },
        { id: "logic", emoji: "🧩", name: "Logik" },
        { id: "creative", emoji: "🎨", name: "Kreativ" }
    ];

    const tiers = [
        { id: "free", name: "Kostenfrei", pool: freeModels },
        { id: "limit", name: "Gemäß Limit", pool: limitModels },
        { id: "premium", name: "Premium", pool: premiumModels }
    ];

    let html = `<table style="width:100%; border-collapse: collapse; font-size: 12px;">`;
    html += `<tr><th style="text-align:left; border-bottom:1px solid var(--border-default); padding:4px 4px 8px 4px; color:var(--text-secondary);">Klasse</th>`;
    categories.forEach(c => html += `<th style="text-align:left; border-bottom:1px solid var(--border-default); padding:4px 4px 8px 4px; color:var(--text-secondary);">${c.emoji} ${c.name}</th>`);
    html += `</tr>`;

    tiers.forEach(tier => {
        html += `<tr><td style="padding:10px 4px; border-bottom:1px solid rgba(48,54,61,0.5); color: var(--text-primary); font-weight:600; white-space:nowrap;">${tier.name}</td>`;
        categories.forEach(cat => {
            const champs = getTop3(tier.pool, cat.id);
            if (champs && champs.length > 0) {
                let cellHtml = `<td style="padding:10px 8px; border-bottom:1px solid rgba(48,54,61,0.5); white-space: nowrap; vertical-align: top;">`;
                
                champs.forEach(champ => {
                    const sName = champ.modelId.split("/").pop() || champ.modelId;
                    let score = 0;
                    if (cat.id === "overall") score = Math.round(champ.overallScore * 100);
                    else score = Math.round((champ.categoryScores[cat.id] || 0) * 100);
                    
                    const color = score >= 50 ? 'var(--accent-teal)' : (score > 30 ? 'var(--accent-cyan)' : 'var(--accent-amber)');
                    const isAct = window._activeModel && (window._activeModel.includes(champ.modelId) || champ.modelId.includes(window._activeModel));
                    const actStyle = isAct ? "background: rgba(63, 185, 167, 0.15); border-left: 3px solid var(--accent-teal); padding-left: 4px; border-radius: 0 4px 4px 0;" : "";
                    
                    cellHtml += `<div style="margin-bottom: 8px; padding-top: 2px; padding-bottom: 2px; ${actStyle}">
                                <span style="color:${color}; font-weight:${isAct ? '700' : '600'}; cursor:help;" title="${champ.modelId}">(${score}) ${sName}${isAct ? " ⭐" : ""}</span><br>
                                <span style="color:var(--text-muted); font-size: 11px;">🎯 ${score}% | ⚡ ${Math.round(champ.averageLatency)}ms</span>
                             </div>`;
                });
                
                cellHtml += `</td>`;
                html += cellHtml;
            } else {
                html += `<td style="padding:10px 8px; border-bottom:1px solid rgba(48,54,61,0.5); color:var(--text-muted); font-style:italic; white-space: nowrap; vertical-align: top;">Keine Daten</td>`;
            }
        });
        html += `</tr>`;
    });

    html += `</table>`;
    root.innerHTML = html;
}


// ═══════════════════════════════════════════════════════════════════════════
// Intelligence Hub
// ═══════════════════════════════════════════════════════════════════════════

socket.on("intel_sync", (data) => {
    if (!data || !data.docs) return;
    const tbody = document.getElementById("intel-table-body");
    if (!tbody) return;

    // Store docs for search filtering
    window._intelDocs = data.docs;
    renderIntelTable(data.docs);
});

function renderIntelTable(docs) {
    const tbody = document.getElementById("intel-table-body");
    if (!tbody) return;

    if (docs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="color:var(--text-muted);text-align:center;">Keine Dokumente gefunden</td></tr>';
        return;
    }

    tbody.innerHTML = docs.map(doc => `
        <tr>
            <td>${doc.category || "—"}</td>
            <td>${doc.filename || "—"}</td>
            <td>${doc.title || doc.filename || "—"}</td>
            <td>${doc.date ? new Date(doc.date).toLocaleDateString("de-DE") : "—"}</td>
            <td>${doc.url ? `<a class="intel-link" href="${doc.url}" target="_blank">📄 Öffnen</a>` : "—"}</td>
        </tr>
    `).join("");
}

// Intel Search
const intelSearch = document.getElementById("intel-search");
if (intelSearch) {
    intelSearch.addEventListener("input", (e) => {
        const q = e.target.value.toLowerCase();
        const docs = window._intelDocs || [];
        const filtered = docs.filter(d =>
            (d.filename || "").toLowerCase().includes(q) ||
            (d.title || "").toLowerCase().includes(q) ||
            (d.category || "").toLowerCase().includes(q)
        );
        renderIntelTable(filtered);
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// Chat System
// ═══════════════════════════════════════════════════════════════════════════

function appendChatMessage(msg) {
    const log = document.getElementById("chat-log");
    if (!log) return;

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble " + (msg.role === "user" ? "user" : "assistant");

    const sender = document.createElement("div");
    sender.className = "chat-sender";
    sender.textContent = msg.sender || (msg.role === "user" ? "Du" : "Jolie");
    bubble.appendChild(sender);

    const text = document.createElement("div");
    text.textContent = msg.text || "";
    bubble.appendChild(text);

    log.appendChild(bubble);
    log.scrollTop = log.scrollHeight;

    // Play audio if available
    if (msg.audio) {
        try {
            const audioData = "data:audio/ogg;base64," + msg.audio;
            // Stop currently playing audio
            if (window.currentAudio) {
                window.currentAudio.pause();
                window.currentAudio = null;
            }
            const audio = new Audio(audioData);
            window.currentAudio = audio;
            audio.play().catch(() => {});
        } catch (e) {}
    }
}

// Chat input
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");

if (chatSend) {
    chatSend.addEventListener("click", sendChatMessage);
}
if (chatInput) {
    chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") sendChatMessage();
    });
}

function sendChatMessage() {
    const input = document.getElementById("chat-input");
    if (!input || !input.value.trim()) return;

    // 🛑 ABBRUCH eines laufenden Vorgangs (laufende Audioausgabe oder Agent-Prozess)
    socket.emit("abort_agent");
    if (window.currentAudio) {
        window.currentAudio.pause();
        window.currentAudio = null;
    }

    const text = input.value.trim();
    appendChatMessage({ role: "user", text, sender: "Du", timestamp: Date.now() });
    socket.emit("chat_input", { text });
    input.value = "";

    // Update brain output
    setText("user-display", text.slice(0, 60) + (text.length > 60 ? "..." : ""));
    setText("ai-display", "Denke nach...");
    setOrbState("thinking");
}

// Agent Response
socket.on("agent_response", (data) => {
    if (data.text) {
        appendChatMessage({ role: "assistant", text: data.text, sender: "Jolie", timestamp: Date.now(), audio: data.audio });
        setText("ai-display", data.text.slice(0, 60) + (data.text.length > 60 ? "..." : ""));
    }
    setOrbState("idle");
});

socket.on("transcription", (data) => {
    if (data.text) {
        setText("user-display", data.text.slice(0, 60));
    }
});

// ═══════════════════════════════════════════════════════════════════════════
// Voice Input (Hold to Speak)
// ═══════════════════════════════════════════════════════════════════════════

let mediaRecorder = null;
let audioChunks = [];
const micBtn = document.getElementById("mic-btn");

if (micBtn) {
    micBtn.addEventListener("mousedown", startRecording);
    micBtn.addEventListener("mouseup", stopRecording);
    micBtn.addEventListener("mouseleave", stopRecording);
    // Touch support
    micBtn.addEventListener("touchstart", (e) => { e.preventDefault(); startRecording(); });
    micBtn.addEventListener("touchend", (e) => { e.preventDefault(); stopRecording(); });
}

async function startRecording() {
    // 🛑 ABBRUCH eines laufenden Vorgangs (laufende Audioausgabe oder Agent-Prozess)
    socket.emit("abort_agent");
    if (window.currentAudio) {
        window.currentAudio.pause();
        window.currentAudio = null;
    }
    
    // Set UI to idle in case it was stuck thinking
    setOrbState("idle");

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
        audioChunks = [];
        mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
        mediaRecorder.start();
        if (micBtn) micBtn.classList.add("recording");
        setOrbState("listening");
    } catch (err) {
        console.error("Mikrofon-Fehler:", err);
    }
}

function stopRecording() {
    if (!mediaRecorder || mediaRecorder.state !== "recording") return;
    mediaRecorder.stop();
    if (micBtn) micBtn.classList.remove("recording");

    mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
            const base64 = reader.result.split(",")[1];
            socket.emit("voice_input", { audio: base64, format: "webm" });
            setOrbState("thinking");
        };
        reader.readAsDataURL(blob);
        // Stop all tracks
        mediaRecorder.stream.getTracks().forEach(t => t.stop());
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// Economy Controls
// ═══════════════════════════════════════════════════════════════════════════

const updateBudgetBtn = document.getElementById("update-budget");
if (updateBudgetBtn) {
    updateBudgetBtn.addEventListener("click", () => {
        const input = parseFloat(document.getElementById("max-input-price")?.value || "0");
        const output = parseFloat(document.getElementById("max-output-price")?.value || "0");
        socket.emit("set_budget", { input, output });
    });
}

const budgetLockToggle = document.getElementById("btn-toggle-lock");
if (budgetLockToggle) {
    budgetLockToggle.addEventListener("click", () => {
        const isActive = budgetLockToggle.classList.toggle("active");
        socket.emit("toggle_budget_lock", { locked: isActive });
    });
}

const magicToggle = document.getElementById("magic-mode-toggle");
if (magicToggle) {
    magicToggle.addEventListener("click", () => {
        const isActive = magicToggle.classList.toggle("active");
        socket.emit("toggle_magic_mode", { enabled: isActive });
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// Heartbeat Renderer
// ═══════════════════════════════════════════════════════════════════════════

function renderHeartbeat(hb) {
    const circle = document.getElementById("heartbeat-status");
    const label = document.getElementById("heartbeat-label");
    const timestamp = document.getElementById("heartbeat-timestamp");
    const checks = document.getElementById("heartbeat-checks");

    if (circle) {
        circle.className = "heartbeat-circle " + hb.status;
        const icons = { healthy: "💚", degraded: "💛", critical: "🔴" };
        circle.textContent = icons[hb.status] || "❓";
    }
    if (label) {
        const labels = { healthy: "Gesund", degraded: "Eingeschränkt", critical: "Kritisch" };
        label.textContent = labels[hb.status] || hb.status;
    }
    if (timestamp) {
        const ago = Math.round((Date.now() - hb.timestamp) / 1000);
        timestamp.textContent = `Letzter Check: vor ${ago}s (${hb.tickDurationMs}ms)`;
    }
    if (checks && hb.checks) {
        const statusIcons = { ok: "✅", warning: "⚠️", critical: "🔴" };
        checks.innerHTML = hb.checks.map(c =>
            `<div class="heartbeat-check">${statusIcons[c.status] || "❓"} ${c.name}: ${c.message}</div>`
        ).join("");
    }

    // Update Security view
    setText("sec-heartbeat-status", hb.status === "healthy" ? "Gesund" : hb.status === "degraded" ? "Eingeschränkt" : "Kritisch");
}

// ═══════════════════════════════════════════════════════════════════════════
// Quota Renderer
// ═══════════════════════════════════════════════════════════════════════════

function renderQuotas(quotas) {
    const container = document.getElementById("quota-model-grid");
    if (!container) return;

    let html = "";
    for (const [modelId, q] of Object.entries(quotas)) {
        const shortName = q.label || modelId.split("/").pop();
        let segments = "";
        for (let i = 0; i < 5; i++) {
            const cls = i < q.bars ? (q.bars <= 1 ? "low" : "filled") : "empty";
            segments += `<div class="quota-segment ${cls}"></div>`;
        }
        html += `<div class="quota-item">
            <span class="quota-label" title="${modelId}">${shortName}</span>
            <div class="quota-bars">${segments}</div>
        </div>`;
    }
    container.innerHTML = html || '<span style="color:var(--text-muted)">Keine Quota-Daten</span>';
}

// ═══════════════════════════════════════════════════════════════════════════
// Desktop Window Manager (Drag, Resize, Persist)
// ═══════════════════════════════════════════════════════════════════════════

const WM_STORAGE_KEY = "gravity_claw_wm_layout_v1";

// Default Layout Definition
const defaultLayout = {
    // Operations View
    "widget-manager": { left: 20, top: 20, width: 440, height: 180, zIndex: 10 },
    "widget-activity": { left: 480, top: 20, width: 440, height: 180, zIndex: 10 },
    "widget-interaction": { left: 20, top: 220, width: 440, height: 320, zIndex: 10 },
    "widget-chat": { left: 480, top: 220, width: 440, height: 320, zIndex: 10 },
    "widget-heartbeat": { left: 20, top: 560, width: 440, height: 150, zIndex: 10 },
    "widget-cron": { left: 480, top: 560, width: 440, height: 150, zIndex: 10 },

    // Infrastructure View
    "widget-economy": { left: 20, top: 20, width: 440, height: 320, zIndex: 10 },
    "widget-health": { left: 480, top: 20, width: 440, height: 220, zIndex: 10 },
    "widget-scouting": { left: 20, top: 360, width: 900, height: 200, zIndex: 10 },
    "widget-quota": { left: 940, top: 20, width: 320, height: 320, zIndex: 10 },
    "widget-skills": { left: 940, top: 360, width: 320, height: 200, zIndex: 10 },

    // Intelligence View
    "widget-intel-hub": { left: 20, top: 20, width: 1200, height: 600, zIndex: 10 },

    // Security View
    "widget-security-hub": { left: 20, top: 20, width: 600, height: 400, zIndex: 10 },

    // Audits View
    "widget-audit-hub": { left: 20, top: 20, width: 1200, height: 600, zIndex: 10 }
};

let currentZIndex = 100;

function initWindowManager() {
    let savedLayout = {};
    try {
        const stored = localStorage.getItem(WM_STORAGE_KEY);
        if (stored) savedLayout = JSON.parse(stored);
    } catch (e) {}

    document.querySelectorAll(".widget-card").forEach(card => {
        // 1. Wrap content natively
        card.classList.remove("span-2", "span-4");
        
        const header = card.querySelector(".widget-header");
        const content = document.createElement("div");
        content.className = "widget-content";
        
        Array.from(card.children).forEach(child => {
            if (child !== header && !child.classList?.contains("resize-handle")) {
                content.appendChild(child);
            }
        });
        card.appendChild(content);

        // 2. Add Resize Handles
        const rx = document.createElement("div"); rx.className = "resize-handle resize-r";
        const ry = document.createElement("div"); ry.className = "resize-handle resize-b";
        const rxy = document.createElement("div"); rxy.className = "resize-handle resize-br";
        card.appendChild(rx); card.appendChild(ry); card.appendChild(rxy);

        // 3. Apply Layout Coordinates
        const id = card.id;
        let layout = savedLayout[id] || defaultLayout[id] || { left: 20, top: 20, width: 300, height: 200, zIndex: 10 };
        
        // 🚨 WICHTIGER FIX: Korrumpierte Null-Werte aus der localStorage retten
        if (!layout.width || layout.width < 50 || !layout.height || layout.height < 50) {
            layout = defaultLayout[id] || { left: 20, top: 20, width: 300, height: 200, zIndex: 10 };
        }
        
        card.style.left = layout.left + "px";
        card.style.top = layout.top + "px";
        card.style.width = layout.width + "px";
        card.style.height = layout.height + "px";
        card.style.zIndex = layout.zIndex;
        if (layout.zIndex > currentZIndex) currentZIndex = parseInt(layout.zIndex);

        // 4. Bind Events
        bindWindowManagerEvents(card, header, rx, ry, rxy);
    });

    const resetBtn = document.getElementById("btn-reset-layout");
    if (resetBtn) {
        resetBtn.addEventListener("click", () => {
            if (confirm("Möchtest du das Layout wirklich auf die Standardanordnung zurücksetzen?")) {
                localStorage.removeItem(WM_STORAGE_KEY);
                location.reload();
            }
        });
    }

    const distributeBtn = document.getElementById("btn-distribute-layout");
    if (distributeBtn) {
        distributeBtn.addEventListener("click", () => {
            const activeView = document.querySelector('.view-container.active');
            if (!activeView) return;
            
            // Get all visible widgets
            const widgets = Array.from(activeView.querySelectorAll('.widget-card'));
            if (widgets.length === 0) return;
            
            // 1. Sort by X to group into columns
            widgets.sort((a, b) => a.offsetLeft - b.offsetLeft);
            
            // 2. Group into Columns (tolerance 200px to act as snap-to-column)
            const columns = [];
            let currentCol = [];
            let colX = -1;
            
            widgets.forEach(w => {
                if (colX === -1 || Math.abs(w.offsetLeft - colX) < 200) {
                    currentCol.push(w);
                    if (colX === -1) colX = w.offsetLeft;
                } else {
                    columns.push(currentCol);
                    currentCol = [w];
                    colX = w.offsetLeft;
                }
            });
            if (currentCol.length > 0) columns.push(currentCol);
            
            // 3. Calculate max width of each column (to calculate gaps)
            const colWidths = columns.map(col => {
                let maxW = 0;
                col.forEach(w => { if (w.offsetWidth > maxW) maxW = w.offsetWidth; });
                return maxW;
            });
            
            let totalColWidth = 0;
            colWidths.forEach(w => totalColWidth += w);
            
            const maxWidth = activeView.clientWidth;
            const gap = (maxWidth - totalColWidth) / (columns.length + 1);
            
            // 4. Distribute columns horizontally and organize vertically within
            let currentX = gap;
            
            columns.forEach((col, index) => {
                // Sort widgets in this column vertically (top to bottom)
                col.sort((a,b) => a.offsetTop - b.offsetTop);
                
                let currentY = 20; // 20px padding from top
                const cWidth = colWidths[index];
                
                col.forEach(w => {
                    // Center the widget within its column if it's narrower than the column max width
                    const offsetX = (cWidth - w.offsetWidth) / 2;
                    
                    w.style.transition = "all 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)";
                    w.style.left = (currentX + offsetX) + "px";
                    w.style.top = currentY + "px";
                    
                    // Advance Y for the next widget in this column
                    currentY += w.offsetHeight + 40; // 40px vertical gap
                    
                    setTimeout(() => { w.style.transition = "border-color 0.2s ease, box-shadow 0.2s ease"; }, 400);
                });
                
                // Advance X for next column
                currentX += cWidth + gap;
            });
            
            saveLayout();
        });
    }
}

function bindWindowManagerEvents(card, header, rx, ry, rxy) {
    let isDragging = false;
    let isResizing = false;
    let resizeDir = "";
    let startX, startY, startW, startH, startLeft, startTop;

    const bringToFront = () => {
        currentZIndex++;
        card.style.zIndex = currentZIndex;
        saveLayout();
    };

    card.addEventListener("mousedown", bringToFront);

    // --- Dragging ---
    header.addEventListener("mousedown", (e) => {
        if (e.target.tagName === "BUTTON") return; // Allow clicking buttons in header
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = card.offsetLeft;
        startTop = card.offsetTop;
        card.classList.add("dragging");
        bringToFront();
        e.preventDefault();
    });

    // --- Resizing ---
    const startResize = (dir, e) => {
        isResizing = true;
        resizeDir = dir;
        startX = e.clientX;
        startY = e.clientY;
        startW = card.offsetWidth;
        startH = card.offsetHeight;
        bringToFront();
        e.preventDefault();
        e.stopPropagation(); // prevent dragging
    };

    rx.addEventListener("mousedown", (e) => startResize("r", e));
    ry.addEventListener("mousedown", (e) => startResize("b", e));
    rxy.addEventListener("mousedown", (e) => startResize("br", e));

    document.addEventListener("mousemove", (e) => {
        if (isDragging) {
            let nX = startLeft + (e.clientX - startX);
            let nY = startTop + (e.clientY - startY);
            if (nY < 0) nY = 0; // Prevent pushing above screen
            card.style.left = nX + "px";
            card.style.top = nY + "px";
        } else if (isResizing) {
            if (resizeDir.includes("r")) {
                let nW = startW + (e.clientX - startX);
                card.style.width = Math.max(250, nW) + "px";
            }
            if (resizeDir.includes("b")) {
                let nH = startH + (e.clientY - startY);
                card.style.height = Math.max(100, nH) + "px";
            }
        }
    });

    document.addEventListener("mouseup", () => {
        if (isDragging || isResizing) {
            isDragging = false;
            isResizing = false;
            card.classList.remove("dragging");
            saveLayout();
        }
    });
}

function saveLayout() {
    let layout = {};
    try {
        const stored = localStorage.getItem(WM_STORAGE_KEY);
        if (stored) layout = JSON.parse(stored);
    } catch (e) {}

    document.querySelectorAll(".widget-card").forEach(card => {
        // 🚨 WICHTIG: Nur sichtbare Widgets aktualisieren, sonst überschreiben wir versteckte Tabs mit (0/0)
        if (card.offsetWidth > 0 && card.offsetHeight > 0) {
            layout[card.id] = {
                left: card.offsetLeft,
                top: card.offsetTop,
                width: card.offsetWidth,
                height: card.offsetHeight,
                zIndex: card.style.zIndex
            };
        }
    });
    localStorage.setItem(WM_STORAGE_KEY, JSON.stringify(layout));
}

// ═══════════════════════════════════════════════════════════════════════════
// Utility Functions
// ═══════════════════════════════════════════════════════════════════════════

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function getMemoryColor(pct) {
    if (pct < 50) return "green";
    if (pct < 70) return "cyan";
    if (pct < 85) return "amber";
    return "red";
}

function formatUptime(seconds) {
    if (!seconds || seconds < 0) return "—";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${h}h ${m}m ${s}s`;
}

function setOrbState(state) {
    const orb = document.getElementById("orb-box");
    if (!orb) return;
    orb.className = "";
    if (state === "listening" || state === "thinking") {
        orb.className = state;
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Initial State
// ═══════════════════════════════════════════════════════════════════════════
console.log("🪐 Gravity Claw Dashboard v3.0 — Hyper-Modern Obsidian loaded.");

document.addEventListener("DOMContentLoaded", () => {
    // 1. Lade als erstes den zuletzt gespeicherten Tab (falls vorhanden)
    try {
        const savedTabId = localStorage.getItem("gravity_claw_active_tab");
        if (savedTabId) {
            const btn = document.querySelector(`.nav-btn[data-view="${savedTabId}"]`);
            if (btn) btn.click();
        }
    } catch (e) {}

    // 2. Initialisiere die Fenster
    initWindowManager();
});
