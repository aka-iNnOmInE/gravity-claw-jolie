const socket = io();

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
const dashRadius = getEl('dash-radius');
const dashCheckpoint = getEl('dash-checkpoint');

let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let currentAudio = null; // 🔊 Track current playback
let fadeTimer;
let currentUserId = null; // 🛡️ Store ID for correct settings sync

// --- Socket Events ---
let staleTimerInterval = null;
let disconnectedAt = null;

socket.on('connect', () => {
    connStatus.innerText = '✅ Web-Server Online';
    connStatus.style.color = '#55efc4';
    // Clear stale mode
    document.body.classList.remove('stale');
    disconnectedAt = null;
    if (staleTimerInterval) { clearInterval(staleTimerInterval); staleTimerInterval = null; }
});

socket.on('disconnect', () => {
    connStatus.innerText = '❌ Web-Server Offline';
    connStatus.style.color = '#ff7675';
    // Activate stale mode
    document.body.classList.add('stale');
    disconnectedAt = Date.now();
    const timerEl = document.getElementById('stale-timer');
    staleTimerInterval = setInterval(() => {
        if (timerEl && disconnectedAt) {
            const secs = Math.floor((Date.now() - disconnectedAt) / 1000);
            const m = Math.floor(secs / 60);
            const s = secs % 60;
            timerEl.textContent = `Offline seit ${m}m ${s}s`;
        }
    }, 1000);
});

socket.on('dash_update', (data) => {
    if (data.task && dashTask) dashTask.innerText = data.task;
    if (data.status && dashStatus) dashStatus.innerText = data.status;
    if (data.radius && dashRadius) dashRadius.innerText = data.radius;
    if (data.checkpoint && dashCheckpoint) dashCheckpoint.innerText = data.checkpoint;

    // --- Metrics V38+ ---
    const pulseEl = document.getElementById('dash-pulse');
    if (pulseEl && data.pulse !== undefined) {
        pulseEl.textContent = `${data.pulse} ms`;
        pulseEl.className = (data.pulse > 200) ? 'status-bad' : 'status-good';
    }

    const consistencyEl = document.getElementById('dash-consistency');
    if (consistencyEl && data.consistency !== undefined) {
        consistencyEl.textContent = `${data.consistency}%`;
        consistencyEl.className = (data.consistency < 90) ? 'status-warning' : 'status-good';
    }

    // --- Dynamic Cron List ---
    if (data.cronTasks && Array.isArray(data.cronTasks)) {
        const cronList = document.getElementById('cron-list');
        if (cronList) {
            cronList.innerHTML = '';
            if (data.cronTasks.length === 0) {
                cronList.innerHTML = '<li style="color: var(--text-dim); font-style: italic;">Keine aktiven Jobs.</li>';
            } else {
                data.cronTasks.forEach(t => {
                    const li = document.createElement('li');
                    li.style.padding = '8px 0';
                    li.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
                    li.innerHTML = `
                        <div style="font-weight: 600;">${t.name}</div>
                        <div style="font-size: 0.7rem; color: var(--text-dim);">${t.cron_expr}</div>
                    `;
                    cronList.appendChild(li);
                });
            }
        }
    }

    // --- Stability Monitoring ---
    const alertBox = document.getElementById('stability-alert');
    const alertText = document.getElementById('alert-text');
    let hasWarning = false;
    let warningMsg = "";

    if (data.memory !== undefined) {
        const memBar = document.getElementById('memory-bar');
        const memVal = document.getElementById('memory-val');
        if (memBar) memBar.style.width = `${data.memory}%`;
        if (memVal) memVal.innerText = `${Math.round(data.memory)}%`;
        
        if (memBar) {
            memBar.classList.remove('warning', 'critical');
            if (data.memory > 85) {
                memBar.classList.add('critical');
                hasWarning = true;
                warningMsg = "📍 <strong>Gedächtnis fast voll!</strong> Zeit für eine Zusammenfassung oder einen neuen Thread.";
            } else if (data.memory > 60) {
                memBar.classList.add('warning');
            }
        }
    }

    if (data.step !== undefined && data.max_steps !== undefined) {
        const stepBar = document.getElementById('step-bar');
        const stepVal = document.getElementById('step-val');
        const percent = (data.step / data.max_steps) * 100;
        if (stepBar) stepBar.style.width = `${percent}%`;
        if (stepVal) stepVal.innerText = `${data.step} / ${data.max_steps}`;

        if (stepBar) {
            stepBar.classList.remove('warning', 'critical');
            if (data.step >= data.max_steps - 3) {
                stepBar.classList.add('critical');
                hasWarning = true;
                warningMsg = "⚠️ <strong>Schleifen-Gefahr!</strong> Limit an Schritten fast erreicht.";
            } else if (data.step >= data.max_steps / 2) {
                stepBar.classList.add('warning');
            }
        }
    }

    if (hasWarning) {
        alertText.innerHTML = warningMsg;
        alertBox.style.display = 'block';
    } else {
        alertBox.style.display = 'none';
    }

    if (data.plan && Array.isArray(data.plan)) {
        const planList = document.getElementById('plan-list');
        if (planList) {
            planList.innerHTML = '';
            if (data.plan.length === 0) {
                planList.innerHTML = '<li style="color: var(--text-dim); font-style: italic;">Kein aktiver Plan.</li>';
            } else {
                data.plan.forEach(step => {
                    const li = document.createElement('li');
                    li.style.marginBottom = '5px';
                    li.innerHTML = `• ${step}`;
                    planList.appendChild(li);
                });
            }
        }
    }

    // --- Dynamic Channel Monitor ---
    if (data.channels && Array.isArray(data.channels)) {
        const channelList = document.getElementById('channel-list');
        if (channelList) {
            channelList.innerHTML = '';
            data.channels.forEach(ch => {
                const div = document.createElement('div');
                div.style.display = 'flex';
                div.style.justifyContent = 'space-between';
                div.style.alignItems = 'center';
                div.style.padding = '8px 12px';
                div.style.background = 'rgba(255,255,255,0.02)';
                div.style.borderRadius = '10px';
                div.innerHTML = `
                    <span style="font-weight: 600;">📡 ${ch.title}</span>
                    <span style="font-size: 0.7rem; color: ${ (ch.status === 'Online' || ch.status === 'Aktiv') ? '#55efc4' : '#ff7675'}; padding: 2px 6px; background: rgba(0,0,0,0.2); border-radius: 4px;">${ch.status}</span>
                `;
                channelList.appendChild(div);
            });
        }
    }

    // --- Dynamic Health Stats ---
    if (data.latency !== undefined) {
        const latVal = document.getElementById('latency-val');
        const latDot = document.getElementById('latency-dot');
        if (latVal && latDot) {
            if (data.latency === -1) {
                latVal.innerText = 'Offline';
                latVal.style.color = '#ff7675';
                latDot.className = 'pulse-dot red';
            } else {
                latVal.innerText = `${data.latency} ms`;
                const color = data.latency > 800 ? '#ff7675' : (data.latency > 250 ? '#fdcb6e' : '#55efc4');
                latVal.style.color = color;
                latDot.className = data.latency > 800 ? 'pulse-dot red' : (data.latency > 250 ? 'pulse-dot yellow' : 'pulse-dot green');
            }
        }
    }

    if (data.uptime !== undefined) {
        const uptVal = document.getElementById('uptime-val');
        if (uptVal) {
            const h = Math.floor(data.uptime / 3600);
            const m = Math.floor((data.uptime % 3600) / 60);
            const s = data.uptime % 60;
            uptVal.innerText = `${h > 0 ? h+'h ' : ''}${m}m ${s}s`;
        }
    }

    if (data.integrity !== undefined) {
        const intStatus = document.getElementById('integrity-status');
        const intDot = document.getElementById('integrity-dot');
        if (intStatus) {
            intStatus.innerText = data.integrity;
            if (data.integrity === 'Exzellent' || data.integrity === 'OK') {
                intStatus.style.color = '#55efc4'; // Green
                if (intDot) intDot.className = 'pulse-dot green';
            } else if (data.integrity.includes('Warnung') || data.integrity.includes('Prüfung')) {
                intStatus.style.color = '#fdcb6e'; // Yellow
                if (intDot) intDot.className = 'pulse-dot yellow';
            } else {
                intStatus.style.color = '#ff7675'; // Red
                if (intDot) intDot.className = 'pulse-dot red';
            }
        }
    }

    // --- Dynamic Skills List ---
    if (data.skills && Array.isArray(data.skills)) {
        const skillsList = document.getElementById('skills-list');
        if (skillsList) {
            skillsList.innerHTML = '';
            data.skills.forEach(skill => {
                const div = document.createElement('div');
                div.style.display = 'flex';
                div.style.alignItems = 'center';
                div.style.padding = '8px 12px';
                div.style.background = 'rgba(108, 92, 231, 0.05)';
                div.style.border = '1px solid rgba(108, 92, 231, 0.1)';
                div.style.borderRadius = '10px';
                div.innerHTML = `
                    <span style="font-size: 1.1rem; margin-right: 10px;">🧬</span>
                    <span style="font-weight: 600; text-transform: capitalize;">${skill}</span>
                `;
                skillsList.appendChild(div);
            });
        }
    }

    // --- Deep Health: VoIP Sidecar ---
    if (data.voipStatus !== undefined) {
        const voipVal = document.getElementById('voip-val');
        const voipDot = document.getElementById('voip-dot');
        if (voipVal && voipDot) {
            voipVal.innerText = data.voipStatus;
            if (data.voipStatus === 'Online') {
                voipVal.style.color = '#55efc4';
                voipDot.className = 'pulse-dot green';
            } else {
                voipVal.style.color = '#fdcb6e';
                voipDot.className = 'pulse-dot yellow';
            }
        }
    }

    // --- Deep Health: Database ---
    if (data.dbStatus !== undefined) {
        const dbVal = document.getElementById('db-val');
        const dbDot = document.getElementById('db-dot');
        if (dbVal && dbDot) {
            dbVal.innerText = data.dbStatus;
            if (data.dbStatus === 'OK') {
                dbVal.style.color = '#55efc4';
                dbDot.className = 'pulse-dot green';
            } else {
                dbVal.style.color = '#ff7675';
                dbDot.className = 'pulse-dot red';
            }
        }
    }

    // --- 🚀 NEW: Loop Lag ---
    if (data.loopLag !== undefined) {
        const lagVal = document.getElementById('lag-val');
        const lagDot = document.getElementById('lag-dot');
        if (lagVal && lagDot) {
            lagVal.innerText = `${data.loopLag} ms`;
            if (data.loopLag < 100) {
                lagVal.style.color = '#55efc4';
                lagDot.className = 'pulse-dot green';
            } else if (data.loopLag < 500) {
                lagVal.style.color = '#fdcb6e';
                lagDot.className = 'pulse-dot yellow';
            } else {
                lagVal.style.color = '#ff7675';
                lagDot.className = 'pulse-dot red';
            }
        }
    }

    // --- 🛡️ NEW: Newsletter Safety ---
    if (data.newsletterSafety !== undefined) {
        const newsVal = document.getElementById('news-safety-val');
        const newsDot = document.getElementById('news-safety-dot');
        if (newsVal && newsDot) {
            newsVal.innerText = data.newsletterSafety;
            if (data.newsletterSafety === 'Aktiv' || data.newsletterSafety === 'Bestätigt') {
                newsVal.style.color = '#55efc4';
                newsDot.className = 'pulse-dot green';
            } else {
                newsVal.style.color = '#fdcb6e';
                newsDot.className = 'pulse-dot yellow';
            }
        }
    }

    // --- 🧠 NEW: Consistency Audit ---
    if (data.consistencyCheck !== undefined) {
        const conVal = document.getElementById('consistency-val');
        const conDot = document.getElementById('consistency-dot');
        if (conVal && conDot) {
            conVal.innerText = data.consistencyCheck;
            if (data.consistencyCheck === 'Healthy' || data.consistencyCheck === 'Synchron') {
                conVal.style.color = '#55efc4';
                conDot.className = 'pulse-dot green';
            } else {
                conVal.style.color = '#ff7675';
                conDot.className = 'pulse-dot red';
            }
        }
    }

    // --- 📡 Port Status (Fixed) ---
    const portVal = document.getElementById('port-val');
    const portDot = document.getElementById('port-dot');
    if (portVal && portDot) {
        portVal.innerText = 'Besetzt (OK)';
        portVal.style.color = '#55efc4';
        portDot.className = 'pulse-dot green';
    }

    // --- System Quota (Per-Model 5 Bars) ---
    if (data.modelQuotas !== undefined) {
        const grid = document.getElementById('quota-model-grid');
        if (grid) {
            grid.innerHTML = '';
            for (const [key, model] of Object.entries(data.modelQuotas)) {
                const row = document.createElement('div');
                row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(0,0,0,0.15); border-radius: 10px; border: 1px solid var(--border); margin-bottom: 4px;';
                
                const now = Date.now();
                const isDrought = model.droughtUntil && model.droughtUntil > now;
                
                // Short label & Specialty
                let shortName = model.label.replace('(Thinking)', '').replace(' 4.6', '').replace(' 3.1', '').replace('(Medium)', '').trim();
                const tierIcon = model.tier === 'free' ? '⚡' : '💎';
                const isCritical = model.bars <= 1 || isDrought;

                // Build 5 dots
                let dotsHtml = '';
                if (isDrought) {
                    const diffMs = model.droughtUntil - now;
                    const hours = diffMs / (1000 * 60 * 60);
                    const label = hours > 24 ? `${(hours / 24).toFixed(1)}d` : `${Math.ceil(hours)}h`;
                    dotsHtml = `<span style="font-size: 0.6rem; color: #ff7675; font-weight: bold; background: rgba(255,118,117,0.1); padding: 2px 6px; border-radius: 4px; border: 1px solid rgba(255,118,117,0.3);">GESPERRT: ${label}</span>`;
                } else {
                    for (let i = 1; i <= 5; i++) {
                        const active = i <= model.bars;
                        let dotColor = 'rgba(255,255,255,0.08)';
                        if (active) {
                            if (model.bars >= 4) dotColor = 'var(--accent)';
                            else if (model.bars === 3) dotColor = '#fdcb6e';
                            else if (model.bars === 2) dotColor = '#e17055';
                            else dotColor = '#ff7675';
                        }
                        const glow = active && model.bars >= 4 ? 'box-shadow: 0 0 6px var(--accent-glow);' : '';
                        dotsHtml += `<span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:${dotColor}; ${glow} transition: all 0.5s ease;"></span>`;
                    }
                }

                // Specialty Tag
                const specialtyHtml = `<span style="font-size: 0.55rem; color: #fff; background: rgba(255,255,255,0.1); padding: 1px 4px; border-radius: 3px; font-weight: 600; text-transform: uppercase;">${model.specialty || ''}</span>`;
                const warningHtml = isCritical ? `<span style="color: #ff7675; font-size: 0.8rem; margin-right: 2px;">⚠️</span>` : '';

                row.innerHTML = `
                    <div style="display: flex; flex-direction: column; gap: 2px; min-width: 100px; ${isDrought ? 'opacity: 0.6;' : ''}">
                        <span style="color: var(--text); font-weight: 500; font-size: 0.65rem; white-space: nowrap;">${tierIcon} ${shortName}</span>
                        <div style="display: flex; align-items: center; gap: 4px;">
                            ${warningHtml}${specialtyHtml}
                        </div>
                    </div>
                    <span style="display: flex; gap: 3px; align-items: center;">${dotsHtml}</span>
                `;
                grid.appendChild(row);
            }
        }
    }

    // --- Deep Health: Guardian ---
    if (data.guardianStatus !== undefined) {
        const gVal = document.getElementById('guardian-val');
        const gDot = document.getElementById('guardian-dot');
        if (gVal && gDot) {
            gVal.innerText = data.guardianStatus;
            if (data.guardianStatus === 'Active') {
                gVal.style.color = '#55efc4';
                gDot.className = 'pulse-dot green';
            } else if (data.guardianStatus === 'Stale') {
                gVal.style.color = '#fdcb6e';
                gDot.className = 'pulse-dot yellow';
            } else {
                gVal.style.color = '#ff7675';
                gDot.className = 'pulse-dot red';
            }
        }
    }

    // --- Dynamic Economy Stats ---
    if (data.credits !== undefined) {
        const credVal = document.getElementById('credits-value');
        if (credVal) credVal.innerText = `$${data.credits.toFixed(4)}`;
    }
    if (data.activeModel) {
        const modelVal = document.getElementById('active-model-name');
        if (modelVal) {
            const shortName = data.activeModel.split('/').pop() || data.activeModel;
            modelVal.innerText = shortName;
        }
    }
    if (data.activeModelPrices) {
        const inPrice = document.getElementById('active-in-price');
        const outPrice = document.getElementById('active-out-price');
        if (inPrice) inPrice.innerText = `$${data.activeModelPrices.input.toFixed(2)}`;
        if (outPrice) outPrice.innerText = `$${data.activeModelPrices.output.toFixed(2)}`;
    }

    // --- Model History ---
    if (data.modelHistory && Array.isArray(data.modelHistory)) {
        const historyList = document.getElementById('model-history-list');
        if (historyList) {
            historyList.innerHTML = '';
            if (data.modelHistory.length === 0) {
                historyList.innerHTML = '<span style="font-size: 0.6rem; color: var(--text-dim); font-style: italic;">Kein Verlauf...</span>';
            } else {
                data.modelHistory.forEach(modelId => {
                    const span = document.createElement('span');
                    span.className = 'tool-btn-mini';
                    span.style.fontSize = '0.65rem';
                    span.style.padding = '2px 8px';
                    span.style.whiteSpace = 'nowrap';
                    span.style.background = 'rgba(255,255,255,0.05)';
                    span.style.borderRadius = '5px';
                    span.innerText = modelId.split('/').pop() || modelId;
                    historyList.appendChild(span);
                });
            }
        }
    }
});

socket.on('budget_sync', (data) => {
    if (data.userId) currentUserId = data.userId;
    if (data.input !== undefined) document.getElementById('max-input-price').value = data.input;
    if (data.output !== undefined) document.getElementById('max-output-price').value = data.output;
    if (data.syncEnabled !== undefined && syncToggle) {
        syncToggle.checked = data.syncEnabled;
    }
    if (data.magicModeEnabled !== undefined && magicModeToggle) {
        magicModeToggle.checked = data.magicModeEnabled;
    }
    if (data.budgetLocked) {
        applyBudgetLockedUI(true);
    } else {
        applyBudgetLockedUI(false);
    }
});

socket.on('system_status', (data) => {
    if (data.telegramOnline) {
        connStatus.innerText = '✅ Alle Systeme Bereit';
        connStatus.style.color = '#55efc4';
    } else {
        connStatus.innerText = '⚠️ Telegram Offline';
        connStatus.style.color = '#fdcb6e'; // Orange
    }
});

socket.on('transcription', (data) => {
    userDisplay.innerText = `Du: "${data.text}"`;
    outputBox.classList.add('visible');
    aiDisplay.innerText = 'Jolie überlegt...';
    orbBox.classList.remove('listening');
    orbBox.classList.add('thinking');
    
    // Clear any existing fade timer when new input starts
    if (fadeTimer) clearTimeout(fadeTimer);
});

socket.on('agent_response', (data) => {
    orbBox.classList.remove('thinking');

    // 📊 Route Technical Reports to persistent box
    if (data.modelId && data.modelId.startsWith('internal/')) {
        reportContent.innerText = data.text;
        reportBox.classList.add('visible');
        
        // Show only the polite intro in the ai chat display
        if (data.speech) {
            aiDisplay.innerText = data.speech;
        } else {
            aiDisplay.innerText = "Hier ist die gewünschte Information.";
        }
    } else {
        // Regular conversation
        aiDisplay.innerText = data.text;
    }

    // --- Sync to Chat History Widget ---
    appendChatMessage({ role: 'assistant', text: data.text, timestamp: Date.now() });
});

socket.on('activity_sync', (payload) => {
renderActivity(payload.data);
});

socket.on('scouting_sync', (ratings) => {
    if (!ratings || typeof ratings !== 'object') return;
    const models = Object.values(ratings);
    const total = models.length;
    document.getElementById('scout-total').textContent = total;

    // Find last scout time
    let lastTime = 0;
    models.forEach(m => { if (m.lastTested > lastTime) lastTime = m.lastTested; });
    document.getElementById('scout-last-time').textContent = lastTime ? new Date(lastTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : '—';

    // Find best model per category
    const categories = ['logic', 'creative', 'summarization'];
    const displayNames = { logic: 'logic', creative: 'creative', summarization: 'summary' };

    categories.forEach(cat => {
        const sorted = models
            .filter(m => m.categoryScores && m.categoryScores[cat] > 0)
            .sort((a, b) => (b.categoryScores[cat] * b.successRate) - (a.categoryScores[cat] * a.successRate));
        
        const displayCat = displayNames[cat];
        const modelEl = document.getElementById(`scout-${displayCat}-model`);
        const statsEl = document.getElementById(`scout-${displayCat}-stats`);
        
        if (sorted.length > 0) {
            const best = sorted[0];
            const shortName = best.modelId.split('/').pop().replace(':free', '');
            modelEl.textContent = shortName;
            modelEl.title = best.modelId;
            statsEl.textContent = `${Math.round(best.averageLatency)}ms · ${Math.round(best.successRate * 100)}%`;
        } else {
            modelEl.textContent = '—';
            statsEl.textContent = 'No data';
        }
    });
});

socket.on('dash_update', (data) => {
if (data.chatMessage) {
    appendChatMessage(data.chatMessage);
    
    // Auto-play if assistant message has audio
    if (data.chatMessage.role === 'assistant' && data.chatMessage.audio) {
        playDashboardAudio(data.chatMessage.audio);
    }
}
// ... rest
});

// --- Chat Input & History Sync ---

const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');
const syncToggle = document.getElementById('sync-telegram-toggle');
const magicModeToggle = document.getElementById('magic-mode-toggle');

if (syncToggle) {
    syncToggle.onchange = (e) => {
        socket.emit('toggle_telegram_sync', { enabled: e.target.checked });
    };
}

if (magicModeToggle) {
    magicModeToggle.onchange = (e) => {
        socket.emit('toggle_magic_mode', { enabled: e.target.checked });
    };
}

if (chatInput && chatSend) {
const sendMessage = () => {
    const text = chatInput.value.trim();
    if (text) {
        // Instant local feedback (only if sync is on, it will be mirrored back eventually, but we want speed)
        appendChatMessage({ role: 'user', text, timestamp: Date.now() });
        
        // Send to Backend
        socket.emit('chat_input', { text });
        chatInput.value = '';
        
        // Visual feedback on Orb
        orbBox.classList.add('thinking');
        aiDisplay.innerText = 'Jolie überlegt...';
        outputBox.classList.add('visible');
    }
};

chatSend.onclick = sendMessage;
chatInput.onkeydown = (e) => {
    if (e.key === 'Enter') sendMessage();
};
}

function renderActivity(data) {
const container = document.getElementById('activity-chart');
if (!container) return;

container.innerHTML = '';
if (!data || data.length === 0) return;

const maxScore = Math.max(...data.map(d => d.score), 10);

data.forEach(point => {
    const bar = document.createElement('div');
    bar.className = 'activity-bar';
    const heightPercent = Math.min((point.score / maxScore) * 100, 100);
    bar.style.height = `${heightPercent}%`;
    bar.title = `${point.hour}: Score ${point.score}`;
    if (heightPercent > 70) bar.style.boxShadow = '0 0 10px var(--accent-glow)';
    container.appendChild(bar);
});

const startTime = document.getElementById('start-time');
const endTime = document.getElementById('end-time');
if (startTime) startTime.textContent = data[0].hour;
if (endTime) endTime.textContent = 'Jetzt';
}

// Budget Control
const updateBudgetBtn = document.getElementById('update-budget');

if (updateBudgetBtn) {
    function applyBudgetLockedUI(locked) {
        if (locked) {
            updateBudgetBtn.style.background = '#ff7675';
            updateBudgetBtn.style.color = '#fff';
            updateBudgetBtn.innerText = '🔒 Budget Gesperrt';
            updateBudgetBtn.classList.add('locked');
        } else {
            updateBudgetBtn.style.background = 'var(--accent)';
            updateBudgetBtn.style.color = '#000';
            updateBudgetBtn.innerText = 'Budget Sperren';
            updateBudgetBtn.classList.remove('locked');
        }
    }

    updateBudgetBtn.onclick = () => {
        const inputVal = document.getElementById('max-input-price').value;
        const outputVal = document.getElementById('max-output-price').value;
        const input = parseFloat(inputVal);
        const output = parseFloat(outputVal);
        
        if (isNaN(input) || isNaN(output) || input < 0 || output < 0) {
            alert("❌ Ungültiger Preis: Bitte gib positive Zahlen ein!");
            return;
        }

        socket.emit('set_budget', { input, output, userId: currentUserId });
        applyBudgetLockedUI(true);
        setTimeout(() => alert(`Preis-Limits synchronisiert: $${input} / $${output}`), 10);
    };

    // Reset button if user types in inputs
    const resetBudgetBtn = () => {
        if (updateBudgetBtn.classList.contains('locked')) {
            applyBudgetLockedUI(false);
            socket.emit('toggle_budget_lock', { locked: false });
        }
    };

    const inputField = document.getElementById('max-input-price');
    const outputField = document.getElementById('max-output-price');
    if (inputField) inputField.oninput = resetBudgetBtn;
    if (outputField) outputField.oninput = resetBudgetBtn;
}

// Layout Control Center Toggle
const toggleLayoutMenuBtn = document.getElementById('toggle-layout-menu');
const layoutSubmenu = document.getElementById('layout-submenu');

if (toggleLayoutMenuBtn && layoutSubmenu) {
toggleLayoutMenuBtn.onclick = (e) => {
    e.stopPropagation();
    layoutSubmenu.classList.toggle('visible');
};

// Close menu when clicking outside
document.addEventListener('click', (e) => {
    if (!layoutSubmenu.contains(e.target) && e.target !== toggleLayoutMenuBtn) {
        layoutSubmenu.classList.remove('visible');
    }
});
}

// Professional Layout Management (Optimized for FullHD 1920x1080)
const LAYOUT_DEFAULTS = {
    // DESKTOP 1: OPERATIONS (3-Column Grid)
    'manager-dashboard': { x: 0, y: 0, w: '100%', h: 'auto' },
    'activity-monitor': { x: 0, y: 0, w: '100%', h: '160px' },
    'channel-monitor': { x: 0, y: 0, w: '100%', h: '240px' },
    
    'interaction-zone': { x: 0, y: 0, w: '100%', h: '280px' },
    'chat-widget': { x: 0, y: 0, w: '100%', h: '580px' },
    
    'voice-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    'audio-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    'health-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    
    // DESKTOP 2: INFRASTRUCTURE
    'quota-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    'economy-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    'scouting-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
    'skills-widget': { x: 0, y: 0, w: '100%', h: 'auto' }
};

// Hook for Desktop Switching (can be used to trigger saves/loads)
window.onDesktopSwitch = (n) => {
    console.log(`Switched to Desktop ${n}`);
    // Optional: Auto-save or sync specific grid states
};

function applyLayout(layout) {
Object.keys(layout).forEach(id => {
    if (draggableWidgets[id]) {
        const w = draggableWidgets[id];
        const data = layout[id];
        
        w.xOffset = data.x || 0;
        w.yOffset = data.y || 0;
        w.initialX = w.xOffset;
        w.initialY = w.yOffset;
        w.currentX = w.xOffset;
        w.currentY = w.yOffset;
        
        w.setTranslate(w.xOffset, w.yOffset);
        if (data.w) w.el.style.width = data.w;
        if (data.h) w.el.style.height = data.h;
        
        w.saveData(); // Persist
    }
});
}

function applyFactoryDefault() {
    if (confirm("🚨 Dashboard auf Werkseinstellungen zurücksetzen? Alle individuellen Fenster-Positionen gehen verloren.")) {
        // Clear all widget positions in localStorage
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('widget_meta_') || key.startsWith('dashboard_layout_')) {
                localStorage.removeItem(key);
            }
        });
        
        // Reset all current widget instances
        Object.values(draggableWidgets).forEach(w => w.reset());
        
        applyLayout(LAYOUT_DEFAULTS);
        alert("🚀 Dashboard auf Werkseinstellungen zurückgesetzt! Lade neu...");
        location.reload(); 
    }
}

function saveGlobalLayout(slot) {
const layout = {};
Object.keys(draggableWidgets).forEach(id => {
    const w = draggableWidgets[id];
    layout[id] = {
        x: w.xOffset,
        y: w.yOffset,
        w: w.el.style.width,
        h: w.el.style.height
    };
});
localStorage.setItem(`dashboard_layout_${slot}`, JSON.stringify(layout));
alert(`${slot === 'favorite' ? '🌟 Favorit' : '🔬 Test-Layout'} gespeichert!`);
}

function restoreGlobalLayout(slot) {
const saved = localStorage.getItem(`dashboard_layout_${slot}`);
if (!saved) {
    alert("⚠️ Kein Checkpoint für diesen Slot gefunden!");
    return;
}
applyLayout(JSON.parse(saved));
alert(`${slot === 'favorite' ? '🌟 Favorit' : '🔬 Test-Layout'} geladen!`);
}

// Event Binding
document.getElementById('apply-default').onclick = applyFactoryDefault;
document.getElementById('save-fav').onclick = () => saveGlobalLayout('favorite');
document.getElementById('restore-fav').onclick = () => restoreGlobalLayout('favorite');
document.getElementById('save-test').onclick = () => saveGlobalLayout('sandbox');
document.getElementById('restore-test').onclick = () => restoreGlobalLayout('sandbox');

// Global Chat Mirror Listener (for incoming Telegram messages)
socket.on('dash_update', (data) => {
// ... existing dash_update logic handled in the main listener ...
// We added the specific chatMessage check in the main socket.on('dash_update') block
});

// Helper function to append messages to history
function appendChatMessage(msg) {
const chatLog = document.getElementById('chat-log');
if (!chatLog) return;

// Remove "Keine Nachrichten" if present
const placeholder = chatLog.querySelector('div[style*="italic"]');
if (placeholder) placeholder.remove();

const msgDiv = document.createElement('div');
msgDiv.style.padding = '10px 14px';
msgDiv.style.borderRadius = '15px';
msgDiv.style.maxWidth = '85%';
msgDiv.style.wordBreak = 'break-word';
msgDiv.style.fontSize = '0.9rem';
msgDiv.style.lineHeight = '1.4';
msgDiv.style.boxShadow = '0 2px 5px rgba(0,0,0,0.1)';

if (msg.role === 'user') {
    msgDiv.style.alignSelf = 'flex-end';
    msgDiv.style.background = 'linear-gradient(135deg, var(--accent), #a29bfe)';
    msgDiv.style.color = 'white';
    msgDiv.style.borderBottomRightRadius = '2px';
    msgDiv.innerHTML = `<span style="font-size: 0.7rem; opacity: 0.8; display: block; margin-bottom: 4px;">${msg.sender || 'Heinz'}</span> ${msg.text}`;
} else {
    msgDiv.style.alignSelf = 'flex-start';
    msgDiv.style.background = 'rgba(255,255,255,0.08)';
    msgDiv.style.color = '#fff';
    msgDiv.style.borderBottomLeftRadius = '2px';
    msgDiv.style.border = '1px solid rgba(255,255,255,0.1)';
    msgDiv.innerHTML = `<span style="font-size: 0.7rem; opacity: 0.8; color: var(--accent); display: block; margin-bottom: 4px;">Jolie</span> ${msg.text}`;
}

chatLog.appendChild(msgDiv);

// Smooth scroll to bottom
chatLog.scrollTo({
    top: chatLog.scrollHeight,
    behavior: 'smooth'
});
}

function closeReport() {
reportBox.classList.remove('visible');
}

socket.on('error', (data) => {
orbBox.classList.remove('listening', 'thinking');
outputBox.classList.add('visible');

let userMessage = "Ups, da gab es ein technisches Problem.";
if (data.message && data.message.includes("OpenRouter")) {
    userMessage = "Der KI-Dienst ist momentan überlastet. Bitte versuch es gleich nochmal!";
}

aiDisplay.innerText = userMessage;
console.error("Socket Error:", data);
});

// --- Audio Logic ---
const btnPlayPause = document.getElementById('btn-play-pause');
const btnStop = document.getElementById('btn-stop');
const audioPlayer = document.getElementById('audio-player');
const audioWidget = document.getElementById('audio-widget');

function playDashboardAudio(base64) {
if (!audioPlayer) return;

audioPlayer.src = "data:audio/mp3;base64," + base64;
if (audioWidget) audioWidget.style.display = 'block';

audioPlayer.play().catch(err => console.error("Playback failed:", err));
updateAudioUI(true);
}

function updateAudioUI(isPlaying) {
    if (!btnPlayPause) return;
    if (isPlaying) {
        btnPlayPause.innerHTML = '⏸️';
        btnPlayPause.classList.add('playing');
    } else {
        btnPlayPause.innerHTML = '▶️';
        btnPlayPause.classList.remove('playing');
    }
}
if (btnPlayPause && audioPlayer) {
    btnPlayPause.onclick = () => {
        if (audioPlayer.paused) {
            audioPlayer.play();
            updateAudioUI(true);
        } else {
            audioPlayer.pause();
            updateAudioUI(false);
        }
    };
}

// Sync UI with actual player state
if (audioPlayer) {
    audioPlayer.onplay = () => updateAudioUI(true);
    audioPlayer.onpause = () => updateAudioUI(false);
    audioPlayer.onended = () => updateAudioUI(false);
}

async function startRecording() {
    if (isRecording) return;
    
    // 🛑 Interaction Interruption: Stop audio when user starts speaking
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    isRecording = true;
    audioChunks = [];
    aiDisplay.innerText = "Mikrofon wird aktiviert...";
    outputBox.classList.add('visible');
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        aiDisplay.innerText = "Sprechen Sie jetzt...";
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = async () => {
            aiDisplay.innerText = "Jolie verarbeitet Audio...";
            const audioBlob = new Blob(audioChunks, { type: 'audio/ogg; codecs=opus' });
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = () => {
                const base64data = reader.result.split(',')[1];
                socket.emit('voice_input', { audio: base64data, format: 'ogg' });
            };
        };
        
        mediaRecorder.start();
        orbBox.classList.add('listening');
    } catch (err) {
        console.error("Mic access denied", err);
        aiDisplay.innerText = "Fehler: Mikrofon-Zugriff verweigert.";
        isRecording = false;
    }
}

function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    mediaRecorder.stop();
    mediaRecorder.stream.getTracks().forEach(track => track.stop());
}

// --- Event Listeners ---
micBtn.addEventListener('mousedown', startRecording);
micBtn.addEventListener('mouseup', stopRecording);
micBtn.addEventListener('touchstart', (e) => { e.preventDefault(); startRecording(); });
micBtn.addEventListener('touchend', (e) => { e.preventDefault(); stopRecording(); });

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        // 🛑 Block recording if user is typing in an input or textarea
        if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') return;
        
        e.preventDefault();
        startRecording();
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
        if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') return;
        stopRecording();
    }
});

// --- UI & Layout Management ---
const draggableWidgets = {};
let isDragEnabled = false;
const toggleDragBtn = document.getElementById('toggle-drag');
const resetLayoutBtn = document.getElementById('reset-layout');

class DraggableWidget {
    constructor(id) {
        this.el = document.getElementById(id);
        this.header = this.el.querySelector('.widget-header') || this.el;
        this.resizeHandle = this.el.querySelector('.resize-handle');
        this.id = id;
        
        this.active = false;
        this.isResizing = false;
        
        this.currentX = 0;
        this.currentY = 0;
        this.initialX = 0;
        this.initialY = 0;
        this.xOffset = 0;
        this.yOffset = 0;

        this.initialWidth = 0;
        this.initialHeight = 0;

        this.loadPositionAndSize();
        this.initEvents();
    }

    initEvents() {
        this.header.addEventListener("mousedown", (e) => this.dragStart(e));
        this.header.addEventListener("touchstart", (e) => this.dragStart(e), { passive: false });

        if (this.resizeHandle) {
            this.resizeHandle.addEventListener("mousedown", (e) => this.resizeStart(e));
            this.resizeHandle.addEventListener("touchstart", (e) => this.resizeStart(e), { passive: false });
        }

        window.addEventListener("mouseup", (e) => this.endAction(e));
        window.addEventListener("touchend", (e) => this.endAction(e));

        window.addEventListener("mousemove", (e) => this.performAction(e));
        window.addEventListener("touchmove", (e) => this.performAction(e), { passive: false });
    }

    dragStart(e) {
        if (!isDragEnabled || this.isResizing) return;
        this.el.classList.add('dragging');
        if (e.type === "touchstart") {
            this.initialX = e.touches[0].clientX - this.xOffset;
            this.initialY = e.touches[0].clientY - this.yOffset;
        } else {
            this.initialX = e.clientX - this.xOffset;
            this.initialY = e.clientY - this.yOffset;
        }
        if (e.target === this.header || this.header.contains(e.target)) {
            this.active = true;
        }
    }

    resizeStart(e) {
        if (!isDragEnabled) return;
        this.isResizing = true;
        e.stopPropagation();
        
        const rect = this.el.getBoundingClientRect();
        this.initialWidth = rect.width;
        this.initialHeight = rect.height;
        
        if (e.type === "touchstart") {
            this.initialX = e.touches[0].clientX;
            this.initialY = e.touches[0].clientY;
        } else {
            this.initialX = e.clientX;
            this.initialY = e.clientY;
        }
    }

    endAction(e) {
        if (this.active) {
            this.initialX = this.currentX;
            this.initialY = this.currentY;
            this.active = false;
            this.el.classList.remove('dragging');
            this.saveData();
        }
        if (this.isResizing) {
            this.isResizing = false;
            this.saveData();
        }
    }

    performAction(e) {
        if (this.active) {
            this.drag(e);
        } else if (this.isResizing) {
            this.resize(e);
        }
    }

    drag(e) {
        if (!this.active) return;
        e.preventDefault();
        if (e.type === "touchmove") {
            this.currentX = e.touches[0].clientX - this.initialX;
            this.currentY = e.touches[0].clientY - this.initialY;
        } else {
            this.currentX = e.clientX - this.initialX;
            this.currentY = e.clientY - this.initialY;
        }
        this.xOffset = this.currentX;
        this.yOffset = this.currentY;
        this.setTranslate(this.currentX, this.currentY);
    }

    resize(e) {
        if (!this.isResizing) return;
        e.preventDefault();
        let clientX, clientY;
        if (e.type === "touchmove") {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        const deltaX = clientX - this.initialX;
        const deltaY = clientY - this.initialY;
        this.el.style.width = (this.initialWidth + deltaX) + "px";
        this.el.style.height = (this.initialHeight + deltaY) + "px";
    }

    setTranslate(xPos, yPos) {
        if (xPos === 0 && yPos === 0) {
            this.el.style.transform = '';
        } else {
            this.el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
        }
    }

    saveData() {
        const data = { 
            x: this.xOffset, 
            y: this.yOffset,
            w: this.el.style.width,
            h: this.el.style.height
        };
        localStorage.setItem(`widget_meta_${this.id}`, JSON.stringify(data));
    }

    loadPositionAndSize() {
        const saved = localStorage.getItem(`widget_meta_${this.id}`);
        if (saved) {
            const { x, y, w, h } = JSON.parse(saved);
            this.xOffset = x;
            this.yOffset = y;
            this.initialX = x;
            this.initialY = y;
            this.currentX = x;
            this.currentY = y;
            this.setTranslate(x, y);
            if (w) this.el.style.width = w;
            if (h) this.el.style.height = h;
        }
    }

    reset() {
        this.xOffset = 0;
        this.yOffset = 0;
        this.initialX = 0;
        this.initialY = 0;
        this.currentX = 0;
        this.currentY = 0;
        this.setTranslate(0, 0);
        this.el.style.width = '';
        this.el.style.height = '';
        localStorage.removeItem(`widget_meta_${this.id}`);
    }
}

// Initialize Widgets (Harmonized with the new 3-column structure)
const widgetsToMakeDraggable = [
    'manager-dashboard', 
    'economy-widget', 
    'activity-monitor',
    'health-widget', 
    'interaction-zone', 
    'voice-widget', 
    'chat-widget', 
    'channel-monitor', 
    'skills-widget',
    'report-box',
    'scouting-widget'
];
widgetsToMakeDraggable.forEach(id => {
    const el = document.getElementById(id);
    if (el) draggableWidgets[id] = new DraggableWidget(id);
});

toggleDragBtn.addEventListener('click', () => {
    isDragEnabled = !isDragEnabled;
    toggleDragBtn.classList.toggle('active');
    document.body.classList.toggle('drag-enabled', isDragEnabled);
    toggleDragBtn.innerText = isDragEnabled ? '🔒 Layout sperren' : '🔓 Layout anpassen';
    document.querySelectorAll('.widget').forEach(w => {
        w.style.borderStyle = isDragEnabled ? 'dashed' : 'solid';
        w.style.borderColor = isDragEnabled ? 'var(--accent)' : 'rgba(255,255,255,0.05)';
    });
});

resetLayoutBtn.addEventListener('click', () => {
    if (confirm("🚨 Komplett-Reset: Alle Fenster-Positionen werden gelöscht und das Standard-Layout geladen. Fortfahren?")) {
        // Clear all widget-related localStorage
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('widget_meta_')) localStorage.removeItem(key);
        });
        
        applyLayout(LAYOUT_DEFAULTS);
        alert("🚀 Dashboard auf Werkseinstellungen zurückgesetzt!");
        window.location.reload(); // Reload to ensure clean state
    }
});

function closeReport() {
    reportBox.classList.remove('visible');
}
