// --- 📟 Global Debug Console (Final Stand v10.0) ---
const debugLog = (msg, isErr = false) => {
    const consoleEl = document.getElementById('debug-console');
    if (!consoleEl) { console.log(msg); return; }
    const div = document.createElement('div');
    if (isErr) div.className = 'err';
    div.innerText = `[${new Date().toLocaleTimeString()}] ${isErr ? '❌' : 'ℹ️'} ${msg}`;
    consoleEl.appendChild(div);
    consoleEl.scrollTop = consoleEl.scrollHeight;
};
window.onerror = (msg, url, line, col, error) => {
    debugLog(`${msg} (${line}:${col})`, true);
    return false;
};
window.onunhandledrejection = (e) => {
    debugLog(`Promise: ${e.reason}`, true);
};

debugLog("SYSTEM BOOTING...");

const socket = io();
const LAYOUT_VERSION = "2026.03.30.v13"; // 🚀 ZERO-BASE RESET 🚀

// 🛡️ Defensive DOM Accessors
const getEl = (id) => document.getElementById(id);
let micBtn, orbBox, aiDisplay, userDisplay, outputBox, connStatus, dashTask, dashStatus, dashCheckpoint;
let chatInput, chatSend, chatLog, intelSearch, budgetBtn, lockBtn, magicToggle, inLimit, outLimit;

let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let currentAudio = null;
let currentUserId = null;

// --- 🚦 Dashboard Color Logic ---
const getColor5Tier = (percent) => {
    if (percent >= 80) return "#00ff88"; // Green
    if (percent >= 60) return "#c5ff52"; // Yellow-Green
    if (percent >= 40) return "#ffcc00"; // Yellow
    if (percent >= 20) return "#ff9900"; // Orange
    return "#ff5252"; // Red
};

const getColorLatency = (ms) => {
    if (ms < 0) return "#ff5252";
    if (ms < 80) return "#00ff88";
    if (ms < 200) return "#c5ff52";
    if (ms < 500) return "#ffcc00";
    if (ms < 1000) return "#ff9900";
    return "#ff5252";
};

const getColorBalance = (credits) => {
    if (credits >= 8) return "#00ff88";
    if (credits >= 2) return "#ffcc00";
    return "#ff5252";
};

// --- 📡 Socket Events & Connection ---
socket.on('connect', () => {
    const dot = getEl('conn-dot');
    if (dot) dot.className = 'pulse-dot green';
    if (connStatus) {
        connStatus.innerText = 'Online';
        connStatus.style.color = '#fff';
    }
});

socket.on('disconnect', () => {
    const dot = getEl('conn-dot');
    if (dot) dot.className = 'pulse-dot red';
    if (connStatus) {
        connStatus.innerText = 'Offline';
        connStatus.style.color = '#ff7675';
    }
});

// --- 📊 Main Dashboard Sync ---
socket.on('dash_update', (data) => {
    try {
        // Economy
        if (data.credits !== undefined) {
            const el = getEl('credits-value');
            if (el) {
                el.innerText = `$${Number(data.credits).toFixed(4)}`;
                el.style.color = getColorBalance(data.credits);
            }
        }
        if (data.activeModel) {
            const el = getEl('active-model-name');
            if (el) el.innerText = String(data.activeModel).split('/').pop();
        }
        if (data.activeModelPrices) {
            const inEl = getEl('active-in-price');
            const outEl = getEl('active-out-price');
            if (inEl) inEl.innerText = `$${data.activeModelPrices.input.toFixed(2)}`;
            if (outEl) outEl.innerText = `$${data.activeModelPrices.output.toFixed(2)}`;
        }

        // Status Header
        if (data.task && dashTask) dashTask.innerText = data.task;
        if (data.status && dashStatus) dashStatus.innerText = data.status;
        if (data.checkpoint && dashCheckpoint) dashCheckpoint.innerText = data.checkpoint;

        // Memory & Steps (New/Restored)
        if (data.memory !== undefined) {
            const el = getEl('memory-val');
            if (el) {
                el.innerText = `${data.memory.toFixed(1)}%`;
                el.style.color = getColor5Tier(100 - data.memory); // Inverse since high memory is bad
            }
        }
        if (data.step !== undefined && data.max_steps !== undefined) {
            const valEl = getEl('step-val');
            const barEl = getEl('step-bar');
            const percent = (data.step / data.max_steps) * 100;
            if (valEl) valEl.innerText = `${data.step} / ${data.max_steps}`;
            if (barEl) {
                barEl.style.width = `${percent}%`;
                barEl.style.background = getColor5Tier(percent);
            }
        }

        // Health & Metrics
        if (data.latency !== undefined) {
            const el = getEl('latency-val');
            const dot = getEl('latency-dot');
            if (el) {
                el.innerText = data.latency === -1 ? 'Off' : `${data.latency}ms`;
                el.style.color = getColorLatency(data.latency);
            }
            if (dot) dot.style.background = getColorLatency(data.latency);
        }
        
        const lagVal = data.loopLag !== undefined ? data.loopLag : data.pulse;
        if (lagVal !== undefined) {
            const el = getEl('lag-val');
            const dot = getEl('lag-dot');
            if (el) {
                el.innerText = `${Math.round(lagVal)}ms`;
                el.style.color = getColorLatency(lagVal);
            }
            if (dot) dot.style.background = getColorLatency(lagVal);
        }

        if (data.uptime !== undefined) {
            const el = getEl('uptime-val');
            if (el) {
                const h = Math.floor(data.uptime / 3600);
                const m = Math.floor((data.uptime % 3600) / 60);
                const s = data.uptime % 60;
                el.innerText = `${h > 0 ? h+'h ' : ''}${m}m ${s}s`;
            }
        }
        if (data.dbStatus) {
            const el = getEl('db-val');
            const dot = getEl('db-dot');
            const color = data.dbStatus === 'OK' ? '#00ff88' : '#ff5252';
            if (el) {
                el.innerText = data.dbStatus;
                el.style.color = color;
            }
            if (dot) dot.style.background = color;
        }
        if (data.integrity) {
            const el = getEl('integrity-status');
            const dot = getEl('integrity-dot');
            const color = data.integrity === 'Exzellent' ? '#00ff88' : (data.integrity.includes('OK') ? '#ffcc00' : '#ff5252');
            if (el) {
                el.innerText = data.integrity;
                el.style.color = color;
            }
            if (dot) dot.style.background = color;
        }

        // Scouting Matrix
        if (data.scoutingMatrix) {
            const root = getEl('scouting-matrix-root');
            if (root) {
                root.innerHTML = '';
                const catMap = { overall: '🏆 Overall', logic: '🧠 Logic', creative: '🎨 Creative' };
                const tierCfg = {
                    free: { label: 'Free', color: 'rgba(255,255,255,0.4)' },
                    cheap: { label: 'Cheap', color: '#fdcb6e' },
                    limit: { label: 'Limit', color: 'var(--accent)' }
                };

                Object.entries(data.scoutingMatrix).forEach(([cat, tiers]) => {
                    const sec = document.createElement('div');
                    sec.style.cssText = 'border-bottom: 1px solid rgba(255,255,255,0.03); padding-bottom: 12px; margin-bottom: 12px;';
                    sec.innerHTML = `<div style="font-weight:700; color:var(--accent); font-size:0.8rem; margin-bottom:8px; text-transform:uppercase;">${catMap[cat]||cat}</div>`;
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;';
                    
                    Object.entries(tiers).forEach(([tier, models]) => {
                        const col = document.createElement('div');
                        const cfg = tierCfg[tier] || { label: tier, color: '#fff' };
                        col.innerHTML = `<div style="font-size:0.7rem; color:${cfg.color}; margin-bottom:6px; opacity:0.6; font-weight:600;">${cfg.label.toUpperCase()}</div>`;
                        models.forEach((m, idx) => {
                            const name = m.modelId.split('/').pop().replace(':free','');
                            const item = document.createElement('div');
                            item.style.cssText = `padding: 8px; background: rgba(255,255,255,${idx===0?'0.08':'0.02'}); border-radius: 8px; margin-bottom: 4px; border-left: 3px solid ${idx===0?cfg.color:'transparent'};`;
                            item.innerHTML = `<div style="font-weight:700; font-size:0.9rem; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${name}</div><div style="font-size:0.65rem; opacity:0.6; font-family:monospace;">$${m.price.toFixed(4)}</div>`;
                            col.appendChild(item);
                        });
                        grid.appendChild(col);
                    });
                    sec.appendChild(grid);
                    root.appendChild(sec);
                });
            }
            const scoutTotal = getEl('scout-total');
            if (scoutTotal) scoutTotal.innerText = "Active";
        }

        // Quotas
        if (data.modelQuotas) {
            const grid = getEl('quota-model-grid');
            if (grid) {
                grid.innerHTML = '';
                Object.entries(data.modelQuotas).forEach(([k, q]) => {
                    const row = document.createElement('div');
                    row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:6px 10px; background:rgba(0,0,0,0.1); border-radius:8px; margin-bottom:4px;';
                    let dots = '';
                    for (let i=1; i<=10; i++) dots += `<span style="width:6px; height:6px; border-radius:50%; background:${i<=q.bars?'var(--accent)':'rgba(255,255,255,0.05)'}; margin-left:3px;"></span>`;
                    row.innerHTML = `<span style="font-size:0.8rem; font-weight:600;">${q.label.split(' ').pop()}</span><span style="display:flex;">${dots}</span>`;
                    grid.appendChild(row);
                });
            }
        }

        // Skills
        if (data.skills) {
            const list = getEl('skills-list');
            if (list) {
                list.innerHTML = '';
                data.skills.slice(0, 16).forEach(s => {
                    const div = document.createElement('div');
                    div.style.cssText = 'font-size:0.8rem; padding:6px 10px; font-weight:500; background:rgba(255,255,255,0.03); border-radius:6px; text-align:center; color:var(--text-dim); border:1px solid rgba(255,255,255,0.05);';
                    div.innerText = s;
                    list.appendChild(div);
                });
            }
        }

        // Activity Sync (Global Activity Chart)
        if (data.activityData) renderActivity(data.activityData);

    } catch (e) { console.error("Update fail:", e); }
});

socket.on('transcription', (data) => {
    if (userDisplay) userDisplay.innerText = `Du: "${data.text}"`;
    if (aiDisplay) aiDisplay.innerText = 'Jolie überlegt...';
    if (orbBox) { orbBox.classList.remove('listening'); orbBox.classList.add('thinking'); }
});

socket.on('agent_response', (data) => {
    if (orbBox) orbBox.classList.remove('thinking');
    if (aiDisplay) aiDisplay.innerText = data.text;
    appendChatMessage({ role: 'assistant', text: data.text, timestamp: Date.now() });
});

// --- 🗨️ Chat Implementation (Events moved to initUI) ---
const appendChatMessage = (msg) => {
    if (!chatLog) return;
    const isAi = msg.role === 'assistant';
    const div = document.createElement('div');
    div.className = `chat-bubble ${isAi ? 'bubble-ai' : 'bubble-user'}`;
    div.innerText = msg.text;
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
};

// --- 🎙️ Voice Hub (Events moved to initUI) ---

// --- 📉 Activity Chart ---
function renderActivity(data) {
    const container = getEl('activity-chart');
    if (!container) return;
    container.innerHTML = '';
    const max = Math.max(...data.map(d => d.score), 1);
    data.forEach(p => {
        const bar = document.createElement('div');
        bar.className = 'activity-bar';
        bar.style.height = `${(p.score/max)*100}%`;
        bar.title = `${p.hour}: ${p.score}`;
        container.appendChild(bar);
    });
}

// --- 💰 Budget Actions moved to bottom ---

// --- 📜 Report Box ---
window.closeReport = () => {
    if (reportBox) { reportBox.style.opacity = '0'; reportBox.style.pointerEvents = 'none'; }
};
// --- 🧠 Intelligence Hub Logic ---
let allDocs = [];
let currentSort = { key: 'lastModified', order: 'desc' };

socket.on('intel_sync', (data) => {
    if (data.docs) {
        allDocs = data.docs;
        renderIntelDocs(allDocs);
        const countEl = getEl('intel-count');
        const scanEl = getEl('intel-last-scan');
        if (countEl) countEl.innerText = allDocs.length;
        if (scanEl) scanEl.innerText = new Date().toLocaleTimeString();
    }
});

window.sortDocs = (key) => {
    if (currentSort.key === key) {
        currentSort.order = currentSort.order === 'asc' ? 'desc' : 'asc';
    } else {
        currentSort.key = key;
        currentSort.order = 'asc';
    }
    
    // Update Indicators
    const indicators = ['category', 'filename', 'title', 'relevance', 'lastModified'];
    indicators.forEach(i => {
        const el = getEl(`sort-${i}`);
        if (el) el.innerText = (i === currentSort.key) ? (currentSort.order === 'asc' ? '▴' : '▾') : '';
    });

    renderIntelDocs(allDocs);
};

function renderIntelDocs(docs) {
    const list = getEl('intel-doc-list');
    if (!list) return;
    list.innerHTML = '';

    // Sort current view
    const sorted = [...docs].sort((a,b) => {
        let valA = a[currentSort.key] || '';
        let valB = b[currentSort.key] || '';
        
        if (typeof valA === 'string') valA = valA.toLowerCase();
        if (typeof valB === 'string') valB = valB.toLowerCase();

        if (valA < valB) return currentSort.order === 'asc' ? -1 : 1;
        if (valA > valB) return currentSort.order === 'asc' ? 1 : -1;
        return 0;
    });

    sorted.forEach(doc => {
        const tr = document.createElement('tr');
        tr.className = 'intel-row';
        tr.style.borderBottom = '1px solid var(--border)';
        
        const date = new Date(doc.lastModified).toLocaleDateString();
        const relColor = doc.relevance === 'high' ? 'var(--success)' : (doc.relevance === 'medium' ? 'var(--warning)' : 'var(--text-dim)');

        tr.innerHTML = `
            <td style="padding:12px; color:var(--text-dim); font-size:0.7rem;">${doc.category}</td>
            <td style="padding:12px; color:var(--accent); font-family:monospace; font-size:0.75rem;">${doc.filename}</td>
            <td style="padding:12px; font-weight:600;">${doc.title}</td>
            <td style="padding:12px;"><span style="color:${relColor}; font-size:0.65rem;">● ${doc.relevance.toUpperCase()}</span></td>
            <td style="padding:12px; color:var(--text-dim);">${date}</td>
            <td style="padding:12px; text-align:right;">
                <a href="${doc.path}" target="_blank" class="btn-primary" style="text-decoration:none; display:inline-block; font-size:0.7rem; padding:4px 10px;">ÖFFNEN</a>
            </td>
        `;
        list.appendChild(tr);
    });
}

// --- MAP VIEW IDS ---
const views = ['dash-ops', 'dash-infra', 'intel', 'security', 'audits'];
let navItems = [];
let viewContainers = [];
let topTitle;

function initUI() {
    console.log("🦾 Initializing UI Elements...");
    micBtn = getEl('mic-btn');
    orbBox = getEl('orb-box');
    aiDisplay = getEl('ai-display');
    userDisplay = getEl('user-display');
    outputBox = getEl('output');
    connStatus = getEl('conn-status');
    dashTask = getEl('dash-task');
    dashStatus = getEl('dash-status');
    dashCheckpoint = getEl('dash-checkpoint');
    chatInput = getEl('chat-input');
    chatSend = getEl('chat-send');
    chatLog = getEl('chat-log');
    intelSearch = getEl('intel-search');
    budgetBtn = getEl('update-budget');
    lockBtn = getEl('btn-toggle-lock');
    magicToggle = getEl('magic-mode-toggle');
    inLimit = getEl('max-input-price');
    outLimit = getEl('max-output-price');

    navItems = views.map(v => getEl(`nav-${v}`));
    viewContainers = views.map(v => getEl(`view-${v}`));
    topTitle = getEl('top-title');

    const wrapper = document.querySelector('.wrapper');
    if (wrapper) {
        const rect = wrapper.getBoundingClientRect();
        debugLog(`Audit: Wrapper Size ${Math.round(rect.width)}x${Math.round(rect.height)}`);
        const style = window.getComputedStyle(wrapper);
        debugLog(`Audit: Wrapper Display: ${style.display} / Visibility: ${style.visibility}`);
    }

    const widgetCount = document.querySelectorAll('.grid-stack-item').length;
    debugLog(`DOM Audit: Found ${widgetCount} widgets.`);
    debugLog(`DOM Audit: Found ${viewContainers.filter(c => !!c).length} active views.`);

    // 🗨️ Attach Chat events
    if (chatSend && chatInput) {
        const send = () => {
            const text = chatInput.value.trim();
            if (text) {
                socket.emit('chat_input', { text });
                appendChatMessage({ role: 'user', text, timestamp: Date.now() });
                chatInput.value = '';
                if (aiDisplay) aiDisplay.innerText = 'Jolie überlegt...';
                if (orbBox) orbBox.classList.add('thinking');
            }
        };
        chatSend.onclick = send;
        chatInput.onkeydown = (e) => { if (e.key === 'Enter') send(); };
    }

    // 🎙️ Attach Voice events
    if (micBtn) {
        const startRecording = async () => {
            if (isRecording) return;
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                mediaRecorder = new MediaRecorder(stream);
                audioChunks = [];
                mediaRecorder.ondataavailable = (e) => audioChunks.push(e.data);
                mediaRecorder.onstop = async () => {
                    const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                    const reader = new FileReader();
                    reader.readAsDataURL(audioBlob);
                    reader.onloadend = () => {
                        const base64Audio = reader.result.split(',')[1];
                        socket.emit('voice_input', { audio: base64Audio, format: 'webm' });
                    };
                };
                mediaRecorder.start();
                isRecording = true;
                if (orbBox) orbBox.classList.add('listening');
                micBtn.classList.add('listening');
                if (aiDisplay) aiDisplay.innerText = 'Ich höre zu... (Halten zum Sprechen)';
            } catch (e) { 
                console.error("Mic error:", e); 
                if (aiDisplay) aiDisplay.innerText = 'Mikrofon-Fehler!';
            }
        };
        const stopRecording = () => {
            if (!isRecording) return;
            mediaRecorder.stop();
            isRecording = false;
            if (orbBox) orbBox.classList.remove('listening');
            micBtn.classList.remove('listening');
            if (aiDisplay) aiDisplay.innerText = 'Verarbeite Stimme...';
        };
        micBtn.onmousedown = (e) => { e.preventDefault(); startRecording(); };
        micBtn.onmouseup = (e) => { e.preventDefault(); stopRecording(); };
        micBtn.onmouseleave = (e) => { if (isRecording) stopRecording(); };
        micBtn.ontouchstart = (e) => { e.preventDefault(); startRecording(); };
        micBtn.ontouchend = (e) => { e.preventDefault(); stopRecording(); };
    }

    // 🔌 Intelligence Hub events
    if (intelSearch) {
        intelSearch.oninput = (e) => {
            const term = e.target.value.toLowerCase();
            const filtered = allDocs.filter(d => 
                d.title.toLowerCase().includes(term) || 
                d.category.toLowerCase().includes(term) ||
                d.filename.toLowerCase().includes(term)
            );
            renderIntelDocs(filtered);
        };
    }

    // 💰 Budget Actions
    if (budgetBtn) {
        budgetBtn.onclick = () => {
            const input = parseFloat(inLimit.value);
            const output = parseFloat(outLimit.value);
            if (!isNaN(input) && !isNaN(output)) {
                socket.emit('set_budget', { input, output });
                budgetBtn.innerText = '✅ SAVED';
                budgetBtn.style.background = 'var(--success)';
                setTimeout(() => { 
                    budgetBtn.innerText = 'SAVE BUDGET'; 
                    budgetBtn.style.background = '';
                }, 2000);
            }
        };
    }

    // 🗺️ Navigation Handlers
    views.forEach(v => {
        const nav = getEl(`nav-${v}`);
        if (nav) nav.onclick = (e) => { e.preventDefault(); showView(v); };
    });

    const dashParent = getEl('nav-dashboard');
    if (dashParent) {
        dashParent.onclick = (e) => {
            e.preventDefault();
            const last = localStorage.getItem('gravity_claw_active_view') || 'dash-ops';
            showView(last.startsWith('dash-') ? last : 'dash-ops');
        };
    }
}

function showView(viewName) {
    if (!views.includes(viewName)) {
        console.warn(`🚨 Unknown view "${viewName}". Defaulting to "dash-ops"...`);
        viewName = 'dash-ops';
    }

    views.forEach((v, idx) => {
        if (viewContainers[idx]) {
            viewContainers[idx].style.display = (v === viewName) ? 'block' : 'none';
            if (v === viewName) debugLog(`View Active: [view-${v}] -> display: block`);
        }
        if (navItems[idx]) {
            if (v === viewName) navItems[idx].classList.add('active');
            else navItems[idx].classList.remove('active');
        }
    });

    // 🔄 Sync GridStack with visibility (with small delay for width calculation)
    setTimeout(() => {
        try {
            const activeGrid = (viewName === 'dash-ops') ? gridOps : (viewName === 'dash-infra' ? gridInfra : null);
            if (activeGrid) {
                activeGrid.onParentResize(); // Official v10 method
                activeGrid.setStatic(!isEditMode);
            }
        } catch (e) {
            console.warn("⚠️ [GS] View sync notice:", e.message);
        }
    }, 100);

    // Handle Dashboard Parent Active State
    const dashParent = getEl('nav-dashboard');
    if (dashParent) {
        if (viewName.startsWith('dash-')) dashParent.classList.add('active');
        else dashParent.classList.remove('active');
    }

    if (topTitle) {
        const titleMap = {
            'dash-ops': '🚀 Operations',
            'dash-infra': '⚙️ Infrastructure',
            'intel': '🧠 Intelligence Hub',
            'security': '🛡️ Security',
            'audits': '📋 Audits'
        };
        topTitle.innerText = titleMap[viewName] || 'Dashboard';
    }
    
    if (viewName === 'audits') renderAuditDocs();

    // 💾 Persist View Selection
    localStorage.setItem('gravity_claw_active_view', viewName);
}


// 🚀 Initialize View from Persistence
document.addEventListener('DOMContentLoaded', () => {
    // Moved to layout manager initialization below
});

function renderAuditDocs() {
    const list = getEl('audit-doc-list');
    if (!list) return;
    list.innerHTML = '';

    const audits = allDocs.filter(d => 
        d.category.toLowerCase().includes('audit') || 
        d.category.toLowerCase().includes('journal')
    );

    audits.forEach(doc => {
        const tr = document.createElement('tr');
        tr.className = 'intel-row';
        tr.style.borderBottom = '1px solid var(--border)';
        
        tr.innerHTML = `
            <td style="padding:12px; color:var(--text-dim); font-size:0.7rem;">${doc.category}</td>
            <td style="padding:12px; color:var(--accent); font-family:monospace; font-size:0.75rem;">${doc.filename}</td>
            <td style="padding:12px; font-weight:600;">${doc.title}</td>
            <td style="padding:12px; text-align:right;">
                <a href="${doc.path}" target="_blank" class="btn-primary" style="text-decoration:none; display:inline-block; font-size:0.7rem; padding:4px 10px;">PROLOG</a>
            </td>
        `;
        list.appendChild(tr);
    });
}

// --- 💰 Budget Actions & Sync (Listeners moved to initUI) ---

socket.on('budget_sync', (data) => {
    if (inLimit && data.input !== undefined) inLimit.value = data.input;
    if (outLimit && data.output !== undefined) outLimit.value = data.output;
    
    if (magicToggle && data.magicModeEnabled !== undefined) {
        magicToggle.checked = data.magicModeEnabled;
    }

    if (lockBtn && data.budgetLocked !== undefined) {
        if (data.budgetLocked) {
            lockBtn.classList.add('active');
            lockBtn.innerText = '🔒 LOCKED';
            lockBtn.style.background = 'rgba(255,255,255,0.1)';
            lockBtn.style.borderColor = 'var(--accent)';
        } else {
            lockBtn.classList.remove('active');
            lockBtn.innerText = '🔓 UNLOCKED';
            lockBtn.style.background = '';
            lockBtn.style.borderColor = '';
        }
    }
});
// --- 🛠️ Dashboard Layout Manager (v8.0 Gridstack) ---
let isEditMode = false;
let gridOps, gridInfra;

function applyLayout(grid, layoutData) {
    if (!grid || !layoutData || !Array.isArray(layoutData)) return;
    console.log("🧩 Applying Non-Destructive Layout...");
    layoutData.forEach(item => {
        if (!item.id) return;
        const el = document.querySelector(`.grid-stack-item[gs-id="${item.id}"]`);
        if (el) {
            grid.update(el, { x: item.x, y: item.y, w: item.w, h: item.h });
        }
    });
}

function initLayout() {
    try {
        if (typeof GridStack === 'undefined') {
            console.error("❌ [GS] GridStack library not found! Dashboard will remain static.");
            debugLog("GridStack Missing", true);
            return;
        }
        if (gridOps || gridInfra) {
            debugLog("Layout already active");
            return; 
        }
        
        debugLog("Initializing Dynamic Layout Engine (v10.3)...");
        const statusEl = document.getElementById('grid-status');
        
        // One-time safety cleanup for the new robust engine
        if (!localStorage.getItem('gravity_claw_robust_v3')) {
            localStorage.removeItem('gravity_claw_layout_v8');
            localStorage.setItem('gravity_claw_robust_v3', 'DONE');
            debugLog("Clean Layout State [FORCED]");
        }

        const gsConfig = {
            column: 8,
            cellHeight: 80,
            margin: 12,
            staticGrid: true, 
            float: true,
            handle: '.widget-header', 
            resizable: { handles: 'e,s,se' }, 
            alwaysShowResizeHandle: true
        };

        const opsContainer = document.querySelector('#grid-ops');
        const infraContainer = document.querySelector('#grid-infra');

        if (opsContainer) {
            gridOps = GridStack.init(gsConfig, opsContainer);
            debugLog("Ops Grid [OK]");
        } else {
            console.warn("⚠️ [GS] Container #grid-ops not found.");
        }

        if (infraContainer) {
            gridInfra = GridStack.init(gsConfig, infraContainer);
            debugLog("Infra Grid [OK]");
        } else {
            console.warn("⚠️ [GS] Container #grid-infra not found.");
        }
        
        if (statusEl) {
            statusEl.innerHTML = "[GS READY]";
            statusEl.style.color = "var(--accent)";
        }

        // Apply saved positions safely
        const local = localStorage.getItem('gravity_claw_layout_v8');
        if (local) {
            try {
                const layout = JSON.parse(local);
                if (layout.ops && gridOps) applyLayout(gridOps, layout.ops);
                if (layout.infra && gridInfra) applyLayout(gridInfra, layout.infra);
                debugLog("Positions Restored");
            } catch (e) { debugLog("Restore Fail: " + e.message, true); }
        }
    } catch (e) {
        console.error("❌ [GS] Init Exception:", e);
        debugLog(`Init Error: ${e.message}`, true);
        const statusEl = getEl('grid-status');
        if (statusEl) statusEl.innerHTML = "[GS FAILED]";
    }
}

function toggleEditMode() {
    if (!gridOps) {
        initLayout(); // Lazy init on first edit
    }
    
    isEditMode = !isEditMode;
    const btnEdit = getEl('btn-edit-layout');
    const btnSave = getEl('btn-save-layout');
    
    if (gridOps) {
        try {
            gridOps.setStatic(!isEditMode);
            gridOps.enableMove(isEditMode);
            gridOps.enableResize(isEditMode);
            gridOps.getGridItems().forEach(el => {
                if (isEditMode) el.classList.add('editing');
                else el.classList.remove('editing');
            });
        } catch (e) { console.error("❌ gridOps toggle failed", e); }
    }
    if (gridInfra) {
        try {
            gridInfra.setStatic(!isEditMode);
            gridInfra.enableMove(isEditMode);
            gridInfra.enableResize(isEditMode);
            gridInfra.getGridItems().forEach(el => {
                if (isEditMode) el.classList.add('editing');
                else el.classList.remove('editing');
            });
        } catch (e) { console.error("❌ gridInfra toggle failed", e); }
    }
    console.log(`🛠️ [GS] Edit Mode: ${isEditMode} (v0311-FINAL-REPAIR-v2)`);

    document.body.classList.toggle('drag-enabled', isEditMode);

    document.querySelectorAll('.grid-stack-item').forEach(item => {
        if (isEditMode) item.classList.add('editing');
        else item.classList.remove('editing');
    });

    if (btnEdit) {
        btnEdit.innerText = isEditMode ? '❌ CANCEL' : '🔧 EDIT';
        btnEdit.style.borderColor = isEditMode ? 'var(--danger)' : 'var(--accent)';
        btnEdit.style.color = isEditMode ? 'var(--danger)' : 'var(--accent)';
    }
    if (btnSave) btnSave.style.display = isEditMode ? 'inline-block' : 'none';
}

const btnEdit = getEl('btn-edit-layout');
if (btnEdit) btnEdit.onclick = toggleEditMode;

const btnSave = getEl('btn-save-layout');
if (btnSave) {
    btnSave.onclick = () => {
        const layout = {
            ops: gridOps.save(false), // save without content
            infra: gridInfra.save(false)
        };
        localStorage.setItem('gravity_claw_layout_v8', JSON.stringify(layout));
        socket.emit('save_layout', { layout }); 
        
        btnSave.innerText = '✅ SAVED';
        setTimeout(() => {
            btnSave.innerText = '💾 SAVE LAYOUT';
            toggleEditMode();
        }, 1000);
    };
}

socket.on('layout_sync', (data) => {
    console.log("📥 [LAYOUT] Received sync:", data);
    if (data.layout) {
        try {
            if (data.layout.ops && Array.isArray(data.layout.ops) && data.layout.ops.length > 0 && gridOps) {
                if (data.layout.ops[0].x !== undefined) {
                    applyLayout(gridOps, data.layout.ops);
                }
            }
            if (data.layout.infra && Array.isArray(data.layout.infra) && data.layout.infra.length > 0 && gridInfra) {
                if (data.layout.infra[0].x !== undefined) {
                    applyLayout(gridInfra, data.layout.infra);
                }
            }
        } catch (e) {
            console.error("❌ Layout Update Error:", e);
        }
    }
});

// 🚀 Initialize
document.addEventListener('DOMContentLoaded', () => {
    initUI(); // Initialize DOM references first
    
    // Check for version migration
    const lastVer = localStorage.getItem('gravity_claw_layout_ver');
    if (lastVer !== LAYOUT_VERSION) {
        console.warn("🚨 Old version detected. Clearing storage...");
        localStorage.removeItem('gravity_claw_layout_v8');
        localStorage.setItem('gravity_claw_layout_ver', LAYOUT_VERSION);
    }

    // Restore view (without GridStack init yet)
    let savedView = localStorage.getItem('gravity_claw_active_view');
    
    // Safety Force Reset (Sanitize)
    if (!savedView || !views.includes(savedView)) {
        console.warn("🔄 Invalid or missing view. Resetting to dash-ops.");
        savedView = 'dash-ops';
    }
    
    debugLog("UI Ready. Active View: " + savedView);
    showView(savedView);

    // 🚀 Soft-Startup for Gridstack (500ms delay to allow CSS-First layout to settle)
    setTimeout(() => {
        debugLog("Starting Background Layout Engine...");
        initLayout();
    }, 500);

    const statusEl = getEl('grid-status');
    if (statusEl) {
        statusEl.innerHTML = "[STATIC MODE]";
        statusEl.style.color = "var(--text-dim)";
    }

    // Final Safety resize
    setTimeout(() => { window.dispatchEvent(new Event('resize')); }, 300);
});
