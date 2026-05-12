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

let grids = {};

function initNavigation() {
    const lastTab = localStorage.getItem("gravity_claw_active_tab") || "view-dash-ops";
    switchTab(lastTab);

    // Sidebar navigation events (Snapshot Style)
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const viewId = btn.getAttribute('data-view');
            if (viewId && document.getElementById(viewId)) {
                e.preventDefault();
                switchTab(viewId);
            }
        });
    });
}

window.switchTab = function(viewId) {
    console.log("🔄 [NAV] Switching to view:", viewId);
    
    // Hide all containers
    document.querySelectorAll('.view-container').forEach(c => c.classList.remove('active'));
    
    // Show target
    const target = document.getElementById(viewId);
    if (target) {
        target.classList.add('active');
    }
    
    // Update navigation active states
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-view') === viewId);
    });

    localStorage.setItem('gravity_claw_active_tab', viewId);
    window.dispatchEvent(new Event('resize'));
};

document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    
    // Initialize grids for all views that have them
    document.querySelectorAll('main .grid-stack').forEach(el => {
        const viewId = el.closest('main').id;
        if (!grids[viewId]) {
            grids[viewId] = GridStack.init({
                cellHeight: 70,
                margin: 10,
                staticGrid: true
            }, el);
        }
    });
});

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
        const usedMB = typeof mem === "object" ? mem.usedMB : (typeof mem === "number" ? mem : 0);
        // 🧠 Normierung auf 4096 MB (4 GB)
        const pct = Math.min(100, Math.round((usedMB / 4096) * 1000) / 10);
        
        const el = document.getElementById("memory-val");
        const bar = document.getElementById("memory-bar");
        const dot = document.getElementById("memory-dot");
        
        if (el) {
            el.textContent = usedMB > 0 ? `${usedMB} MB (${pct}%)` : pct + "%";
            el.style.color = pct > 90 ? "var(--danger)" : pct > 75 ? "var(--warning)" : "var(--success)";
        }
        if (bar) {
            bar.style.width = pct + "%";
            bar.style.background = pct > 90 ? "var(--danger)" : pct > 75 ? "var(--warning)" : "var(--accent)";
        }
    }

    // ─── Memory V11 (Active Memory) ──────────────────────────────────────
    if (data.memoryV11) {
        const m = data.memoryV11;
        setText("mem-v11-active", m.activeFacts);
        setText("mem-v11-obsolete", m.obsoleteFacts);
        setText("mem-v11-pending", m.pendingClarify);
        
        const alertEl = document.getElementById("mem-v11-alert");
        if (alertEl) {
            alertEl.style.display = m.pendingClarify > 0 ? "block" : "none";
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
        const max = data.max_steps || 10;
        
        const el = document.getElementById("step-val");
        if (el) {
            el.textContent = max > 0 ? `${step} / ${max}` : "- / -";
        }

        const bar = document.getElementById("step-bar");
        if (bar) {
            const pct = max > 0 ? Math.min(100, (step / max) * 100) : 0;
            bar.style.width = pct + "%";
            bar.style.background = pct >= 100 ? "var(--accent-teal)" : "var(--accent-cyan)";
        }
    }

    // ─── Health ──────────────────────────────────────────────────────────
    if (data.latency !== undefined) {
        const el = document.getElementById("latency-val");
        const dot = document.getElementById("latency-dot");
        if (el) {
            if (data.latency < 0) {
                el.textContent = "Offline";
                el.style.color = "var(--danger)";
                if (dot) dot.style.background = "var(--danger)";
            } else {
                el.textContent = data.latency + "ms";
                const color = data.latency < 150 ? "var(--success)" : data.latency < 500 ? "var(--warning)" : "var(--danger)";
                el.style.color = color;
                if (dot) dot.style.background = color;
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
            const color = isOk ? "var(--success)" : "var(--danger)";
            el.style.color = color;
            if (dot) dot.style.background = color;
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

    // 🧠 V11.2 Active Memory Update
    if (data.memoryV11) {
        const m = data.memoryV11;
        const activeEl = document.getElementById("mem-v11-active");
        const obsoleteEl = document.getElementById("mem-v11-obsolete");
        const pendingEl = document.getElementById("mem-v11-pending");
        const syncEl = document.getElementById("mem-v11-sync");

        if (activeEl) {
            const oldVal = activeEl.textContent;
            activeEl.textContent = m.activeFacts || 0;
            if (oldVal !== activeEl.textContent) {
                activeEl.style.transition = "0.3s";
                activeEl.style.textShadow = "0 0 10px var(--accent-cyan)";
                setTimeout(() => activeEl.style.textShadow = "", 500);
            }
        }
        if (obsoleteEl) obsoleteEl.textContent = m.obsoleteFacts || 0;
        if (pendingEl) pendingEl.textContent = m.pendingClarify || 0;
        
        if (syncEl && m.lastUpdate) {
            const date = new Date(m.lastUpdate);
            syncEl.textContent = `Sync: ${date.toLocaleTimeString("de-DE")}`;
        }

        const alertBox = document.getElementById("mem-v11-alert");
        if (alertBox) {
            alertBox.style.display = (m.pendingClarify > 0) ? "block" : "none";
        }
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

    // ─── Sovereign Quota Analytics ───────────────────────────────────────
    if (data.quotaAnalytics) {
        renderQuotaAnalytics(data.quotaAnalytics);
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

    // ─── Token Usage Sync (Now integrated into Analytics) ────────────────
    if (data.sessionUsage) {
        // Redundant with Analytics, but logging it for diagnostics
        console.log("💰 Session Usage Update:", data.sessionUsage);
    }

    // ─── Status Update ───────────────────────────────────────────────────
    setText("last-update", "Sync: " + new Date().toLocaleTimeString("de-DE"));
});
socket.on("scouting_sync", (ratings) => {
    if (!ratings) return;
    window._scoutingRatings = ratings;
    renderScoutingMatrix(ratings);
});

socket.on("activity_sync", (msg) => {
    const data = msg.data || [];
    const container = document.getElementById("activity-chart");
    const xAxis = document.getElementById("activity-x-axis");
    if (!container) return;

    if (data.length === 0) {
        container.innerHTML = '<span style="color:var(--text-muted); font-size:11px;">Keine Daten</span>';
        if (xAxis) xAxis.innerHTML = "";
        return;
    }

    const maxScore = Math.max(...data.map(d => d.score), 10);
    container.innerHTML = data.map(d => {
        const heightPct = (d.score / maxScore) * 100;
        // Peak logic matching the legend
        const isPeak = d.score > (maxScore * 0.7);
        const color = isPeak ? 'var(--accent-teal)' : 'var(--accent-cyan)';
        const shadow = isPeak ? '0 0 8px rgba(63, 185, 167, 0.4)' : '0 0 8px rgba(88, 166, 255, 0.4)';
        
        return `<div class="activity-bar" 
                     style="height:${heightPct}%; background:${color}; box-shadow:${shadow};"
                     title="Zeit: ${d.hour}h | Score: ${d.score}">
                </div>`;
    }).join("");

    // 🕒 Render X-Axis Labels (Snapshot Style)
    if (xAxis) {
        xAxis.innerHTML = "";
        const labelsToShow = [0, 6, 12, 18, 23];
        labelsToShow.forEach(hour => {
            const idx = data.findIndex(d => parseInt(d.hour) === hour);
            if (idx !== -1) {
                const leftPct = (idx / (data.length - 1)) * 100;
                const label = document.createElement("div");
                label.className = "axis-label-x";
                label.style.left = `${leftPct}%`;
                label.textContent = hour.toString().padStart(2, '0');
                xAxis.appendChild(label);
            }
        });
    }
});

function renderScoutingMatrix(matrix) {
    const root = document.getElementById("scouting-matrix-root");
    if (!root || !matrix) return;
    
    const categories = [
        { id: "overall", emoji: "🏆", name: "GLOBAL" },
        { id: "logic", emoji: "🧩", name: "LOGIC" },
        { id: "creative", emoji: "🎨", name: "CREATIVE" }
    ];

    let html = `<div class="scouting-absolute-grid" style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; padding: 5px;">`;

    categories.forEach(cat => {
        const models = matrix[cat.id] || [];
        html += `<div class="scouting-column">
            <div class="scouting-column-header" style="padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.1); margin-bottom:15px; color:var(--text-muted); font-weight:700; font-size:10px; letter-spacing:1.5px; opacity:0.6;">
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
                <div class="scouting-rank-item" style="margin-bottom: 10px; border-left: 2px solid ${isAct ? 'var(--accent-teal)' : 'transparent'}; padding-left: 8px; transition: all 0.2s;">
                    <div style="font-weight: 700; color:${color}; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor:help;" title="${m.modelId}">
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
    const classMap = {
        "Core Manual": "cat-core",
        "Strategy & Audits": "cat-logs",
        "Community Profile": "cat-profile",
        "Wheels & Brands": "cat-wheels",
        "Battery & Charging": "cat-akku",
        "Parts & Mods": "cat-parts",
        "EUC General": "cat-general",
        "Active Skills": "cat-skills"
    };
    const colorClass = classMap[name] || "";
    let html = `<div class="intel-cat-header ${colorClass}">${name}</div>`;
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

// Intel Search & Filtering
function updateIntelList() {
    const q = (document.getElementById("intel-search")?.value || "").toLowerCase();
    const activeChips = Array.from(document.querySelectorAll(".intel-filter-chip.active")).map(btn => btn.dataset.filter);
    
    const docs = window._intelDocs || [];
    let filtered = docs;

    // Apply text search
    if (q) {
        filtered = filtered.filter(d => 
            (d.filename || "").toLowerCase().includes(q) || 
            (d.title || "").toLowerCase().includes(q) || 
            (d.category || "").toLowerCase().includes(q) ||
            (d.keywords && d.keywords.some(k => k.includes(q)))
        );
    }

    // Apply chip filters (if "All" is not selected)
    if (!activeChips.includes("All")) {
        filtered = filtered.filter(d => activeChips.includes(d.category));
    }

    renderIntelNav(filtered);
}

document.getElementById("intel-search")?.addEventListener("input", updateIntelList);

// Filter Chips click handlers
document.getElementById("intel-filters")?.addEventListener("click", (e) => {
    if (e.target.classList.contains("intel-filter-chip")) {
        const filter = e.target.dataset.filter;
        
        if (filter === "All") {
            // Deselect others, select All
            document.querySelectorAll(".intel-filter-chip").forEach(btn => btn.classList.remove("active"));
            e.target.classList.add("active");
        } else {
            // Deselect All
            document.querySelector(".intel-filter-chip[data-filter='All']")?.classList.remove("active");
            
            // Toggle clicked
            e.target.classList.toggle("active");
            
            // If none are active, fallback to All
            if (document.querySelectorAll(".intel-filter-chip.active").length === 0) {
                document.querySelector(".intel-filter-chip[data-filter='All']")?.classList.add("active");
            }
        }
        updateIntelList();
    }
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
            const audioData = "data:audio/mpeg;base64," + msg.audio; // ⚡ [V7.6] Direct MP3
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
        const ago = Math.max(0, Math.round((Date.now() - hb.timestamp) / 1000));
        const durationInfo = hb.tickDurationMs > 0 ? ` (${hb.tickDurationMs}ms)` : "";
        timestamp.textContent = `Vor ${ago}s geprüft${durationInfo}`;
    }
    if (checks && hb.checks) {
        const statusIcons = { ok: "✅", warning: "⚠️", critical: "🔴" };
        const checksHtml = hb.checks.map(c =>
            `<div class="heartbeat-check" style="font-size:0.75rem; margin-bottom:4px; display:flex; gap:8px; align-items:center;">
                ${statusIcons[c.status] || "❓"} 
                <span style="font-weight:700; color:var(--text-dim); flex:1;">${c.name.split('_').join(' ').toUpperCase()}</span> 
                <span style="color:${c.status === 'ok' ? 'var(--success)' : c.status === 'warning' ? 'var(--warning)' : 'var(--danger)'}">${c.message}</span>
            </div>`
        ).join("");
        
        if (checksHtml) {
            checks.innerHTML = checksHtml;
        }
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
            const isFilled = i < q.bars;
            const cls = isFilled ? (q.bars <= 1 ? "filled low" : "filled") : "";
            segments += `<div class="quota-segment ${cls}"></div>`;
        }
        html += `
            <div class="quota-item">
                <span class="stat-label" style="font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:110px;" title="${modelId}">${shortName}</span>
                <div class="quota-bars">${segments}</div>
            </div>`;
    }
    container.innerHTML = html || '<span style="color:var(--text-muted)">Keine Quota-Daten</span>';
}

// 🚀 Start Sequence
console.log("🚀 Gravity Claw Intelligence Dashboard initialized.");



// 🛡️ [PERMISSION HUB] Sync & Controls
socket.on("permission_sync", (config) => {
    console.log("🛡️ [SECURITY] Permissions synced:", config);
    renderPermissionZones(config.zones);
    renderPermissionTools(config.tools);
});

function renderPermissionZones(zones) {
    const grid = document.getElementById("permission-zones-grid");
    if (!grid || !zones) return;

    grid.innerHTML = Object.values(zones).map(z => {
        const level = z.level || 'locked';
        return `
            <div class="widget-card" style="border-left: 3px solid ${level === 'locked' ? 'var(--accent-red)' : level === 'manual' ? 'var(--accent-amber)' : 'var(--accent-teal)'}; padding: 15px;">
                <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:10px;">
                    <h4 style="font-size:14px; color:var(--text-primary);">${z.name}</h4>
                    <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:var(--bg-tertiary); color:var(--text-secondary); text-transform:uppercase;">${level}</span>
                </div>
                <p style="font-size:12px; color:var(--text-secondary); margin-bottom:12px;">${z.description}</p>
                
                <div style="background:rgba(0,0,0,0.2); padding:8px; border-radius:4px; font-size:11px; color:var(--accent-amber); margin-bottom:15px; border:1px solid rgba(204, 163, 0, 0.1);">
                    ${z.warning}
                </div>

                <div style="display:flex; gap:10px;">
                    <button class="perm-btn ${level === 'locked' ? 'active' : ''}" style="flex:1; font-size:10px; padding:6px 0;" onclick="updateZonePermission('${z.id}', 'locked')">Locked</button>
                    <button class="perm-btn ${level === 'manual' ? 'active' : ''}" style="flex:1; font-size:10px; padding:6px 0;" onclick="updateZonePermission('${z.id}', 'manual')">Manual</button>
                    <button class="perm-btn ${level === 'auto' ? 'active' : ''}" style="flex:1; font-size:10px; padding:6px 0;" onclick="updateZonePermission('${z.id}', 'auto')" ${z.id === 'zone0' ? 'disabled style="opacity:0.3; cursor:not-allowed"' : ''}>Auto</button>
                </div>
            </div>
        `;
    }).join("");
}

function renderPermissionTools(tools) {
    const container = document.getElementById("permission-tools-list");
    if (!container || !tools) return;

    container.innerHTML = Object.entries(tools).map(([name, level]) => {
        return `
            <div class="stat-row" style="padding: 10px; background:var(--bg-tertiary); border-radius:4px;">
                <span class="stat-label" style="font-size:11px; font-family:var(--font-mono)">${name}</span>
                <select class="economy-input" style="width:auto; font-size:11px; padding:2px 5px;" onchange="updateToolPermission('${name}', this.value)">
                    <option value="locked" ${level === 'locked' ? 'selected' : ''}>Locked</option>
                    <option value="manual" ${level === 'manual' ? 'selected' : ''}>Manual</option>
                    <option value="auto" ${level === 'auto' ? 'selected' : ''}>Auto</option>
                </select>
            </div>
        `;
    }).join("");
}

window.updateZonePermission = function(zoneId, level) {
    console.log("📤 [SECURITY] Sending zone update:", zoneId, level);
    socket.emit("update_zone_permission", { zoneId, level });
};

window.updateToolPermission = function(toolName, level) {
    console.log("📤 [SECURITY] Sending tool update:", toolName, level);
    socket.emit("update_tool_permission", { toolName, level });
};


// 🛡️ [V9.0] SOVEREIGN UNIFIED MATRIX LOGIC
let pendingChanges = {};
let currentRules = [];

const RISK_MAP = {
    'send_telegram_message': { risk: 'Datenweitergabe nach außen.', consequence: 'Informationen könnten an unbefugte Dritte gelangen.' },
    'write_repo_file': { risk: 'Programmcode-Manipulation.', consequence: 'Mein Verhalten könnte sich unvorhersehbar ändern.' },
    'make_call': { risk: 'Kosten & Identitäts-Nutzung.', consequence: 'Anrufe in deinem Namen könnten getätigt werden.' },
    'google_calendar_add': { risk: 'Termin-Manipulation.', consequence: 'Dein Zeitplan könnte sabotiert werden.' },
    'google_calendar_list': { risk: 'Privatsphäre-Verlust.', consequence: 'Private Termine werden für mich sichtbar.' }
};

socket.on("smart_rule_sync", (data) => {
    console.log("🛡️ [SECURITY] Matrix synced:", data);
    currentRules = data.rules || [];
    if (Object.keys(pendingChanges).length === 0) {
        renderSovereignMatrix();
    }
});

window.handleWriteChange = function(id, checked) {
    trackChange(id, 'write', checked);
    if (checked) {
        // v9.4 Sovereign Coupling: If W is checked, R must be checked too
        const readCheck = document.getElementById(`read-${id}`);
        if (readCheck && !readCheck.checked) {
            readCheck.checked = true;
            trackChange(id, 'read', true);
        }
    }
};

function renderSovereignMatrix() {
    const body = document.getElementById("sovereign-matrix-body");
    if (!body) return;

    body.innerHTML = currentRules.map(rule => {
        const id = `${rule.tool}:${rule.entityId}`;
        const change = pendingChanges[id] || {};
        const ops = { ...rule.allowedOps, ...(change.allowedOps || {}) };
        const notes = change.notes !== undefined ? change.notes : (rule.notes || "");
        
        const statusClass = rule.status === 'auto' ? 'row-auto' : rule.status === 'manual' ? 'row-manual' : 'row-locked';
        const progress = rule.tool.startsWith('zone_') ? 'MASTER' : `${rule.count}/${rule.threshold}`;
        const date = rule.lastUpdated ? new Date(rule.lastUpdated).toLocaleDateString() : '---';

        // v9.2: Visibility intelligence
        const isReadTool = rule.tool.endsWith('_list') || rule.tool.startsWith('read_') || rule.tool.endsWith('_get');
        const isWriteTool = rule.tool.endsWith('_add') || rule.tool.startsWith('write_') || rule.tool.startsWith('send_');
        const isDeleteTool = rule.tool.includes('delete') || rule.tool.includes('remove');

        return `
            <tr class="${statusClass}" data-id="${id}">
                <td style="padding:12px; font-size:10px;">${date}</td>
                <td style="padding:12px;"><strong>${rule.entityName || rule.entityId}</strong></td>
                <td style="padding:12px;"><code style="color:var(--accent-cyan); font-size:11px;">${rule.tool}</code></td>
                <td style="padding:12px; color:var(--text-muted); font-size:10px;">${rule.zoneName || 'Zone 3: Sandbox'}</td>
                <td style="text-align:center;">
                    <input type="checkbox" id="read-${id}" class="op-checkbox" ${ops.read ? 'checked' : ''} 
                        ${!isReadTool && rule.status !== 'auto' ? 'disabled style="opacity:0.2"' : ''}
                        onchange="trackChange('${id}', 'read', this.checked)">
                </td>
                <td style="text-align:center;">
                    <input type="checkbox" id="write-${id}" class="op-checkbox" ${ops.write ? 'checked' : ''} 
                        ${!isWriteTool ? 'disabled style="opacity:0.2"' : ''}
                        style="${rule.count > 0 && !ops.write ? 'outline:2px solid #ff9100; outline-offset:2px' : ''}"
                        onchange="handleWriteChange('${id}', this.checked)">
                </td>
                <td style="text-align:center;">
                    <input type="checkbox" id="delete-${id}" class="op-checkbox" ${ops.delete ? 'checked' : ''} 
                        ${!isDeleteTool ? 'disabled style="opacity:0.2"' : ''}
                        onchange="trackChange('${id}', 'delete', this.checked)">
                </td>
                <td style="padding:12px; text-align:center;">
                    <span style="font-size:12px; font-weight:700; color:var(--text-secondary); font-family:var(--font-mono)">
                        ${isReadTool ? rule.count : '-'}/${isWriteTool ? rule.count : '-'}/${isDeleteTool ? rule.count : '-'}
                    </span>
                </td>
                <td style="padding:12px; position:relative;">
                    <input type="text" class="edit-note-input" value="${notes}" onchange="trackNote('${id}', this.value)" placeholder="Notiz...">
                </td>
                <td style="text-align:right; padding:12px;">
                    <button class="perm-btn" style="padding:4px 8px; font-size:10px;" onclick="revokeSmartRule('${rule.tool}', '${rule.entityId}')">Reset</button>
                </td>
            </tr>
        `;
    }).join("");
}

window.trackChange = function(id, op, val) {
    if (!pendingChanges[id]) pendingChanges[id] = { allowedOps: {} };
    if (!pendingChanges[id].allowedOps) pendingChanges[id].allowedOps = {};
    pendingChanges[id].allowedOps[op] = val;
    updateSaveButton();
};

window.trackNote = function(id, val) {
    if (!pendingChanges[id]) pendingChanges[id] = {};
    pendingChanges[id].notes = val;
    updateSaveButton();
};

function updateSaveButton() {
    const btn = document.getElementById("btn-save-sovereign");
    if (Object.keys(pendingChanges).length > 0) {
        btn.style.display = "block";
        btn.classList.add("save-btn-active");
    } else {
        btn.style.display = "none";
    }
}

window.saveSovereignChanges = function() {
    console.log("📤 [SECURITY] Applying Sovereign Updates:", pendingChanges);
    socket.emit("apply_sovereign_updates", { changes: pendingChanges });
    pendingChanges = {};
    updateSaveButton();
};

window.showRiskPopover = function(tool) {
    const meta = RISK_MAP[tool] || { risk: 'Allgemeine Operation', consequence: 'Aktion wird im Systemprotokoll dokumentiert.' };
    alert(`🚨 Risikohinweis [${tool}]\n\nRisiko: ${meta.risk}\nFolge: ${meta.consequence}`);
};

window.revokeSmartRule = function(tool, entityId) {
    if (confirm(`Möchtest du das gelernte Vertrauen für '${tool}' (${entityId}) wirklich zurücksetzen?`)) {
        socket.emit("revoke_smart_rule", { tool, entityId });
    }
};

// Search Filter
document.addEventListener('DOMContentLoaded', () => {
    const search = document.getElementById("sovereign-search");
    if (search) {
        search.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            document.querySelectorAll("#sovereign-matrix-body tr").forEach(row => {
                row.style.display = row.innerText.toLowerCase().includes(term) ? "" : "none";
            });
        });
    }
    
    const saveBtn = document.getElementById("btn-save-sovereign");
    if (saveBtn) saveBtn.onclick = saveSovereignChanges;
});

/**
 * Renders the grouped quota analytics data provided by the backend.
 */
function renderQuotaAnalytics(analytics) {
    for (const [groupId, group] of Object.entries(analytics)) {
        const usageEl = document.getElementById(`usage-${groupId}`);
        const timerEl = document.getElementById(`timer-${groupId}`);
        const detailsEl = document.getElementById(`details-${groupId}`);
        
        const g = group;
        const totalTokenStr = g.tokens > 1000000 ? (g.tokens/1000000).toFixed(1) + "M" : 
                             (g.tokens > 1000 ? (g.tokens/1000).toFixed(0) + "k" : g.tokens);

        if (usageEl) {
            usageEl.innerText = `${totalTokenStr} Tokens ($${g.cost.toFixed(3)})`;
        }
        
        if (timerEl) {
            timerEl.innerText = `Refreshes in: ${g.refreshIn}`;
        }

        if (detailsEl && g.modelTotals) {
            detailsEl.innerHTML = Object.entries(g.modelTotals).map(([model, metrics]) => {
                const m = metrics;
                const mTokenStr = m.tokens > 1000000 ? (m.tokens/1000000).toFixed(1) + "M" : 
                                (m.tokens > 1000 ? (m.tokens/1000).toFixed(0) + "k" : m.tokens);
                return `
                    <div class="analytics-detail-row">
                        <span class="analytics-detail-name">${model}</span>
                        <span class="analytics-detail-val">${mTokenStr} ($${m.cost.toFixed(3)})</span>
                    </div>
                `;
            }).join("");
        }
    }
}

/** 
 * GLOBALS for Quota Interaction 
 */
window.promptTimer = function(groupId) {
    const duration = prompt(`Verbleibende Zeit für ${groupId} (Format hh:mm):`, "04:00");
    if (duration && /^\d{1,2}:\d{2}$/.test(duration)) {
        console.log(`📡 Sending timer update for ${groupId}: ${duration}`);
        socket.emit("set_quota_timer", { group: groupId, duration: duration });
    } else if (duration) {
        alert("Ungültiges Format. Bitte hh:mm verwenden (z.B. 04:30).");
    }
};

window.resetUsage = function(groupId) {
    if (confirm(`Soll der sichtbare Verbrauch für ${groupId} wirklich auf 0 zurückgesetzt werden?\n(Hintergrund-Daten bleiben erhalten)`)) {
        socket.emit("reset_quota_usage", { group: groupId });
    }
};
