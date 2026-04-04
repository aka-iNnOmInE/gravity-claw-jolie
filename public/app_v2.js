/**
 * 🚀 [GRAVITY CLAW] Dashboard V3.1 — app_v2.js
 * 
 * Socket.IO Event-Handler und Dashboard-Logik.
 */
console.log("🚀 [GRAVITY CLAW] Dashboard V3.1 Active — app_v2.js LOADED");
window._activeDocId = null; // Ensure fresh start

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
// Utility Functions
// ═══════════════════════════════════════════════════════════════════════════

function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text === undefined || text === null ? "—" : text;
}

function getMemoryColor(pct) {
    if (pct > 90) return "red";
    if (pct > 75) return "amber";
    return "green";
}

function formatUptime(seconds) {
    if (!seconds) return "—";
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}h ${m}m ${s}s`;
}

function setOrbState(state) {
    const orb = document.getElementById("orb-box");
    if (!orb) return;
    orb.className = "";
    if (state && state !== "idle") orb.classList.add(state);
}

function initNavigation() {
    const activeTab = localStorage.getItem("gravity_claw_active_tab") || "view-dash-ops";
    switchTab(activeTab);

    document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const viewId = btn.getAttribute("data-view");
            switchTab(viewId);
            localStorage.setItem("gravity_claw_active_tab", viewId);
        });
    });
}

function switchTab(viewId) {
    document.querySelectorAll(".nav-btn").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-view") === viewId);
    });
    document.querySelectorAll(".view-container").forEach(v => {
        v.classList.toggle("active", v.id === viewId);
    });
}

initNavigation();

// ═══════════════════════════════════════════════════════════════════════════
// Audit Sync
// ═══════════════════════════════════════════════════════════════════════════

socket.on("audit_sync", (data) => {
    if (!data || !data.docs) return;
    const tbody = document.getElementById("audit-table-body");
    if (!tbody) return;

    if (data.docs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="color:var(--text-muted);text-align:center;">Keine Audits gefunden</td></tr>';
        return;
    }

    tbody.innerHTML = data.docs.map(doc => `
        <tr>
            <td>${doc.category || "Audit"}</td>
            <td>${doc.filename || "—"}</td>
            <td>${doc.title || "—"}</td>
            <td>${doc.path ? `<a class="intel-link" href="${doc.path}" target="_blank">📄 Bericht</a>` : "—"}</td>
        </tr>
    `).join("");
});

// ─── Budget & Economy Sync ───────────────────────────────────────────────
socket.on("budget_sync", (data) => {
    if (!data) return;
    
    if (data.input !== undefined) {
        const el = document.getElementById("max-input-price");
        if (el) el.value = data.input;
    }
    if (data.output !== undefined) {
        const el = document.getElementById("max-output-price");
        if (el) el.value = data.output;
    }
    if (data.budgetLocked !== undefined) {
        const btn = document.getElementById("btn-toggle-lock");
        if (btn) btn.classList.toggle("active", data.budgetLocked);
    }
    if (data.magicModeEnabled !== undefined) {
        const btn = document.getElementById("magic-mode-toggle");
        if (btn) btn.classList.toggle("active", data.magicModeEnabled);
    }
    if (data.backgroundScoutingEnabled !== undefined) {
        const btn = document.getElementById("auto-scouting-toggle");
        if (btn) btn.classList.toggle("active", data.backgroundScoutingEnabled);
    }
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
        const mem = data.memory;
        const pct = typeof mem === "object" ? Math.round(mem.pct * 10) / 10 : Math.round(mem * 10) / 10;
        const usedMB = typeof mem === "object" ? mem.usedMB : 0;
        
        const el = document.getElementById("memory-val");
        const bar = document.getElementById("memory-bar");
        const dot = document.getElementById("memory-dot");
        
        if (el) {
            el.textContent = usedMB > 0 ? `${usedMB} MB (${pct}%)` : pct + "%";
            el.className = "stat-value " + getMemoryColor(pct);
        }
        if (bar) {
            bar.style.width = pct + "%";
            bar.style.background = pct > 90 ? "var(--accent-red)" : pct > 75 ? "var(--accent-amber)" : "var(--accent-teal)";
        }
        if (dot) {
            dot.className = "status-dot " + getMemoryColor(pct);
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

    // ─── Budget Sync (Persistence) ──────────────────────────────────────
    if (data.maxInputPrice !== undefined) {
        const el = document.getElementById("max-input-price");
        if (el) el.value = data.maxInputPrice;
    }
    if (data.maxOutputPrice !== undefined) {
        const el = document.getElementById("max-output-price");
        if (el) el.value = data.maxOutputPrice;
    }
    if (data.budgetLocked !== undefined) {
        const btn = document.getElementById("btn-toggle-lock");
        if (btn) btn.classList.toggle("active", data.budgetLocked);
    }
    if (data.magicModeEnabled !== undefined) {
        const btn = document.getElementById("magic-mode-toggle");
        if (btn) btn.classList.toggle("active", data.magicModeEnabled);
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

    // ─── Scouting Matrix (Integrated) ────────────────────────────────────
    if (data.scoutingMatrix) {
        renderScoutingMatrix(data.scoutingMatrix);
    }

    // ─── Status Update ───────────────────────────────────────────────────
    setText("last-update", "Sync: " + new Date().toLocaleTimeString("de-DE"));
});
socket.on("scouting_sync", (ratings) => {
    if (!ratings) return;
    window._scoutingRatings = ratings;
    renderScoutingMatrix(ratings);
});

function renderScoutingMatrix(matrix) {
    const root = document.getElementById("scouting-matrix-root");
    if (!root || !matrix) return;
    
    const categories = [
        { id: "overall", emoji: "🏆", name: "GLOBAL" },
        { id: "logic", emoji: "🧩", name: "LOGIK" },
        { id: "creative", emoji: "🎨", name: "KREATIV" }
    ];

    let html = `<div class="scouting-absolute-grid" style="display:grid; grid-template-columns: repeat(3, 1fr); gap:20px; padding: 5px;">`;

    categories.forEach(cat => {
        const models = matrix[cat.id] || [];
        html += `<div class="scouting-column">
            <div class="scouting-column-header" style="padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1); margin-bottom:15px; colorOver:var(--text-muted); font-weight:700; font-size:10px; letter-spacing:1.5px; opacity:0.6;">
                ${cat.emoji} ${cat.name}
            </div>`;
        
        if (models.length === 0) {
            html += `<div style="color:var(--text-muted); font-style:italic; font-size:11px;">Keine Daten</div>`;
        } else {
            models.forEach(m => {
                const isAct = window._activeModel && (window._activeModel.includes(m.modelId) || m.modelId.includes(window._activeModel));
                
                // 🎨 Price-based Color Palette
                let color = 'var(--accent-amber)'; // Premium (>= $0.05)
                if (m.price === 0) {
                    color = 'var(--accent-teal)'; // Free
                } else if (m.price < 0.05) {
                    color = 'var(--accent-cyan)'; // Cheap
                }

                const shortName = m.modelId.split("/").pop();
                
                html += `
                <div class="scouting-rank-item" style="margin-bottom: 16px; border-left: 2px solid ${isAct ? 'var(--accent-teal)' : 'transparent'}; padding-left: 10px; transition: all 0.2s;">
                    <div style="font-weight: 700; color:${color}; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor:help;" title="${m.modelId}">
                        ${shortName}${isAct ? ' ⭐' : ''}
                    </div>
                    <div style="font-size: 10px; color: var(--text-secondary); margin-top: 3px; display:flex; justify-content:space-between; align-items:center;">
                        <span style="font-weight:600;">🎯 ${m.score.toFixed(1)}%</span>
                        <span style="font-family:var(--font-mono); opacity:0.9; font-size:10px;">$${m.price.toFixed(2)} / $${(m.outPrice || 0).toFixed(2)}</span>
                    </div>
                    <div class="scouting-mini-bar" style="height:3px; background:rgba(255,255,255,0.05); margin-top:6px; border-radius:1.5px; overflow:hidden; width:100%;">
                        <div style="width:${m.score}%; height:100%; background:${color}; opacity:0.6; box-shadow: 0 0 4px ${color}44;"></div>
                    </div>
                </div>`;
            });
        }
        html += `</div>`;
    });

    html += `</div>`;
    root.innerHTML = html;
}


// ═══════════════════════════════════════════════════════════════════════════
// Intelligence Hub
// ═══════════════════════════════════════════════════════════════════════════

socket.on("connect", () => {
    console.log("🟢 [DASH] Connected to server. Requesting intelligence index...");
    socket.emit("request_intel");
});

socket.on("intel_sync", (data) => {
    console.log("📡 [DASH] Received intelligence sync:", data);
    if (!data || !data.docs) return;
    window._intelDocs = data.docs;
    
    // Explicitly clear the nav tree before rendering to ensure the spinner is gone
    const nav = document.getElementById("intel-nav-tree");
    if (nav) nav.innerHTML = ""; 

    renderIntelNav(data.docs);
    
    // Auto-load MASTER_CODEX if nothing is active
    if (!window._activeDocId) {
        const master = data.docs.find(d => 
            d.category.toLowerCase().includes("core") || 
            d.category.toLowerCase().includes("handbuch") ||
            d.filename.includes("MASTER_CODEX")
        );
        if (master) loadIntelDoc(master.id);
    }
});

function renderIntelNav(docs) {
    const nav = document.getElementById("intel-nav-tree");
    if (!nav) {
        // Retry shortly if DOM is still building (async race condition)
        console.warn("⚠️ [DASH] Target element 'intel-nav-tree' not ready. Retrying in 100ms...");
        setTimeout(() => renderIntelNav(docs), 100);
        return;
    }
    console.log("🛠️ [DASH] Rendering Intel Nav with", docs.length, "docs");
    
    // Group by category
    const cats = {};
    docs.forEach(d => {
        if (!cats[d.category]) cats[d.category] = [];
        cats[d.category].push(d);
    });
    console.log("🛠️ [DASH] Categories found:", Object.keys(cats));

    let html = "";
    // Priority order for known categories (handling both DE/EN)
    const priority = [
        ["Core Manual", "Handbuch"],
        ["Strategy & Audits", "Strategie & Audits", "Strategie"],
        ["Active Skills", "Skills"],
        ["Session Journals", "Journale"]
    ];
    
    // 1. Render priority categories
    priority.forEach(aliases => {
        for (const alias of aliases) {
            if (cats[alias]) {
                html += renderCategory(alias, cats[alias]);
                delete cats[alias];
                break; 
            }
        }
    });

    // 2. Render any remaining categories
    Object.keys(cats).forEach(catName => {
        html += renderCategory(catName, cats[catName]);
    });

    nav.innerHTML = html || '<div style="padding:20px; color:var(--text-muted)">Keine Daten verfügbar</div>';
}

function renderCategory(name, docs) {
    let html = `<div class="intel-cat-header">${name}</div>`;
    docs.forEach(doc => {
        const isActive = window._activeDocId && window._activeDocId === doc.id;
        const icon = doc.category === "Active Skills" ? "🧩" : "📄";
        html += `
            <div class="intel-nav-item ${isActive ? 'active' : ''}" data-doc-id="${doc.id}" onclick="loadIntelDoc('${doc.id}')">
                <span>${icon}</span>
                <span>${doc.title}</span>
            </div>
        `;
    });
    return html;
}

async function loadIntelDoc(docId) {
    const doc = window._intelDocs.find(d => d.id === docId);
    if (!doc) return;

    window._activeDocId = docId;
    
    // Clear and set active state
    document.querySelectorAll('.intel-nav-item').forEach(el => {
        el.classList.remove('active');
        if (el.getAttribute('data-doc-id') === docId) el.classList.add('active');
    });

    const contentArea = document.getElementById("intel-content");
    const titleEl = document.getElementById("intel-doc-title");
    const breadcrumb = document.getElementById("intel-breadcrumb");

    if (breadcrumb) breadcrumb.textContent = `Project Codex > ${doc.category}`;
    if (titleEl) titleEl.textContent = doc.title;
    
    if (contentArea) {
        contentArea.innerHTML = '<div class="loading-spinner">Lade Wissen...</div>';
        
        try {
            const resp = await fetch(doc.path);
            const text = await resp.text();
            
            if (doc.type === 'md') {
                contentArea.innerHTML = marked.parse(text);
                // Intercept internal links
                contentArea.querySelectorAll('a').forEach(link => {
                    const href = link.getAttribute('href');
                    if (href && (href.endsWith('.md') || href.includes('#'))) {
                        link.onclick = (e) => {
                            e.preventDefault();
                            handleDocLink(href, doc.path);
                        };
                    }
                });
            } else {
                contentArea.innerHTML = text; // HTML Journal
            }
        } catch (e) {
            contentArea.innerHTML = `<div class="error-box">Fehler beim Laden: ${e.message}</div>`;
        }
    }
}

function handleDocLink(href, currentPath) {
    if (!href) return;
    
    console.log(`🔗 [INTEL-NAV] Intercepted: ${href} (Current: ${currentPath})`);

    // 1. Normalize href
    const cleanHref = href.startsWith('/') ? href : href.replace('./', '');
    const [pathPart, anchor] = cleanHref.split('#');
    const filename = pathPart.split('/').pop().toLowerCase();
    
    // 2. Advanced Lookup
    const docs = window._intelDocs || [];
    const target = docs.find(d => 
        d.id === href || // Direct ID match
        d.path === pathPart || // Full path match
        d.path === "/docs/audit/" + filename || // Audit subdirectory fallback
        d.path === "/docs/skills/" + filename || // Skills subdirectory fallback
        d.filename === filename // Filename match
    );

    if (target) {
        console.log(`🎯 [INTEL-NAV] Match found: ${target.title}`);
        loadIntelDoc(target.id);
        
        // Handle anchor after load
        if (anchor) {
            setTimeout(() => {
                const el = document.getElementsByName(anchor)[0] || document.getElementById(anchor);
                if (el) el.scrollIntoView({ behavior: 'smooth' });
            }, 300);
        }
    } else if (href.startsWith('#')) {
        // Internal anchor within same doc
        const el = document.getElementsByName(anchor || href.substring(1))[0] || document.getElementById(anchor || href.substring(1));
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else {
        // External or unhandled
        console.warn(`⚠️ [INTEL-NAV] No target doc found for: ${href}. Opening in new tab.`);
        window.open(href, '_blank');
    }
}

// Intel Search
document.getElementById("intel-search")?.addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    const docs = window._intelDocs || [];
    const filtered = docs.filter(d => 
        (d.filename || "").toLowerCase().includes(q) || 
        (d.title || "").toLowerCase().includes(q) || 
        (d.category || "").toLowerCase().includes(q) ||
        (d.keywords && d.keywords.some(k => k.includes(q)))
    );
    renderIntelNav(filtered);
});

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
        const inputStr = document.getElementById("max-input-price")?.value || "0";
        const outputStr = document.getElementById("max-output-price")?.value || "0";
        
        // 🧬 Hardened Parsing (handles German comma)
        const input = parseFloat(inputStr.replace(',', '.'));
        const output = parseFloat(outputStr.replace(',', '.'));
        
        socket.emit("set_budget", { input, output });

        // ✨ Visual Feedback
        const originalText = updateBudgetBtn.textContent;
        updateBudgetBtn.textContent = "✅ Gespeichert";
        updateBudgetBtn.style.borderColor = "var(--accent-teal)";
        setTimeout(() => {
            updateBudgetBtn.textContent = originalText;
            updateBudgetBtn.style.borderColor = "";
        }, 2000);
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

const autoScoutingToggle = document.getElementById("auto-scouting-toggle");
if (autoScoutingToggle) {
    autoScoutingToggle.addEventListener("click", () => {
        const isActive = autoScoutingToggle.classList.toggle("active");
        socket.emit("toggle_background_scouting", { enabled: isActive });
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

// 🚀 Start Sequence
console.log("🚀 Gravity Claw Intelligence Dashboard initialized.");



