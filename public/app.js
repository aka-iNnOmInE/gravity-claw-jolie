const socket = io();
const LAYOUT_VERSION = "2026.03.29.v5"; // 🚀 High-Density 4-Column Overhaul

// 🛡️ Defensive DOM Accessors
const getEl = (id) => document.getElementById(id);
const micBtn = getEl('mic-btn');
const orbBox = getEl('orb-box');
const aiDisplay = getEl('ai-display');
const userDisplay = getEl('user-display');
const outputBox = getEl('output');
const connStatus = getEl('conn-status');
const reportBox = getEl('report-box');
const reportContent = getEl('report-content');
const dashTask = getEl('dash-task');
const dashStatus = getEl('dash-status');
const dashCheckpoint = getEl('dash-checkpoint');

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
                    sec.style.cssText = 'border-bottom: 1px solid rgba(255,255,255,0.03); padding-bottom: 8px;';
                    sec.innerHTML = `<div style="font-weight:700; color:var(--accent); font-size:0.6rem; margin-bottom:5px; text-transform:uppercase;">${catMap[cat]||cat}</div>`;
                    const grid = document.createElement('div');
                    grid.style.cssText = 'display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;';
                    
                    Object.entries(tiers).forEach(([tier, models]) => {
                        const col = document.createElement('div');
                        const cfg = tierCfg[tier] || { label: tier, color: '#fff' };
                        col.innerHTML = `<div style="font-size:0.5rem; color:${cfg.color}; margin-bottom:3px; opacity:0.6;">${cfg.label}</div>`;
                        models.forEach((m, idx) => {
                            const name = m.modelId.split('/').pop().replace(':free','');
                            const item = document.createElement('div');
                            item.style.cssText = `padding: 4px; background: rgba(255,255,255,${idx===0?'0.08':'0.02'}); border-radius: 6px; margin-bottom: 2px; border-left: 2px solid ${idx===0?cfg.color:'transparent'};`;
                            item.innerHTML = `<div style="font-weight:700; font-size:0.7rem; color:#fff; overflow:hidden; text-overflow:ellipsis;">${name}</div><div style="font-size:0.45rem; opacity:0.6;">$${m.price.toFixed(4)}</div>`;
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
                    row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:4px 8px; background:rgba(0,0,0,0.1); border-radius:8px; margin-bottom:2px;';
                    let dots = '';
                    for (let i=1; i<=5; i++) dots += `<span style="width:5px; height:5px; border-radius:50%; background:${i<=q.bars?'var(--accent)':'rgba(255,255,255,0.05)'}; margin-left:2px;"></span>`;
                    row.innerHTML = `<span style="font-size:0.6rem;">${q.label.split(' ').pop()}</span><span style="display:flex;">${dots}</span>`;
                    grid.appendChild(row);
                });
            }
        }

        // Skills
        if (data.skills) {
            const list = getEl('skills-list');
            if (list) {
                list.innerHTML = '';
                data.skills.slice(0, 12).forEach(s => {
                    const div = document.createElement('div');
                    div.style.cssText = 'font-size:0.6rem; padding:3px 6px; background:rgba(255,255,255,0.03); border-radius:4px; text-align:center;';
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

// --- 🗨️ Chat Implementation ---
const chatInput = getEl('chat-input');
const chatSend = getEl('chat-send');
const chatLog = getEl('chat-log');

const appendChatMessage = (msg) => {
    if (!chatLog) return;
    const div = document.createElement('div');
    const isAi = msg.role === 'assistant';
    div.className = `chat-bubble ${isAi ? 'bubble-ai' : 'bubble-user'}`;
    div.innerText = msg.text;
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
};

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

// --- 🎙️ Voice Hub (Push-to-Talk) ---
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
            if (micBtn) micBtn.classList.add('listening');
            if (aiDisplay) aiDisplay.innerText = 'Ich höre zu... (Halten zum Sprechen)';
        } catch (e) { 
            console.error("Mic error:", e); 
            if (aiDisplay) aiDisplay.innerText = 'Mikrofon-Fehler! (Berechtigung prüfen)';
        }
    };

    const stopRecording = () => {
        if (!isRecording) return;
        mediaRecorder.stop();
        isRecording = false;
        if (orbBox) orbBox.classList.remove('listening');
        if (micBtn) micBtn.classList.remove('listening');
        if (aiDisplay) aiDisplay.innerText = 'Verarbeite Stimme...';
    };

    micBtn.onmousedown = (e) => { e.preventDefault(); startRecording(); };
    micBtn.onmouseup = (e) => { e.preventDefault(); stopRecording(); };
    micBtn.onmouseleave = (e) => { if (isRecording) stopRecording(); };
    
    // Touch support
    micBtn.ontouchstart = (e) => { e.preventDefault(); startRecording(); };
    micBtn.ontouchend = (e) => { e.preventDefault(); stopRecording(); };
}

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

const intelSearch = getEl('intel-search');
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

// --- MAP VIEW IDS ---
const views = ['dash-ops', 'dash-infra', 'intel', 'security', 'audits'];
const navItems = views.map(v => getEl(`nav-${v}`));
const viewContainers = views.map(v => getEl(`view-${v}`));
const topTitle = getEl('top-title');

function showView(viewName) {
    views.forEach((v, idx) => {
        if (viewContainers[idx]) viewContainers[idx].style.display = (v === viewName) ? 'block' : 'none';
        if (navItems[idx]) {
            if (v === viewName) navItems[idx].classList.add('active');
            else navItems[idx].classList.remove('active');
        }
    });

    // Handle Dashboard Parent Active State
    const navDash = getEl('nav-dashboard');
    if (navDash) {
        if (viewName.startsWith('dash-')) navDash.classList.add('active');
        else navDash.classList.remove('active');
    }

    if (topTitle) {
        const titleMap = {
            'dash-ops': '📊 Operations',
            'dash-infra': '⚙️ Infrastructure',
            'intel': '🧠 Intelligence Hub',
            'security': '🛡️ Security',
            'audits': '📋 Audits'
        };
        topTitle.innerText = titleMap[viewName] || viewName.toUpperCase();
    }
    
    if (viewName === 'audits') renderAuditDocs();
}

// Special handle for Dashboard Parent Click
const navDash = getEl('nav-dashboard');
if (navDash) {
    navDash.onclick = (e) => {
        e.preventDefault();
        showView('dash-ops'); // Default to Ops
    };
}

views.forEach(v => {
    const nav = getEl(`nav-${v}`);
    if (nav) nav.onclick = (e) => { e.preventDefault(); showView(v); };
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

// --- 💰 Budget Actions & Sync ---
const budgetBtn = getEl('update-budget');
const lockBtn = getEl('btn-toggle-lock');
const magicToggle = getEl('magic-mode-toggle');
const inLimit = getEl('max-input-price');
const outLimit = getEl('max-output-price');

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

if (lockBtn) {
    lockBtn.onclick = () => {
        const isLocked = lockBtn.classList.contains('active');
        socket.emit('toggle_budget_lock', { locked: !isLocked });
    };
}

if (magicToggle) {
    magicToggle.onchange = (e) => {
        socket.emit('toggle_magic_mode', { enabled: e.target.checked });
    };
}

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
