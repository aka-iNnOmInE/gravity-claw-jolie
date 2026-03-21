const socket = io();
const micBtn = document.getElementById('mic-btn');
const orbBox = document.getElementById('orb-box');
const aiDisplay = document.getElementById('ai-display');
const userDisplay = document.getElementById('user-display');
const outputBox = document.getElementById('output');
const connStatus = document.getElementById('conn-status');
const reportBox = document.getElementById('report-box');
const reportContent = document.getElementById('report-content');
const dashTask = document.getElementById('dash-task');
const dashRadius = document.getElementById('dash-radius');
const dashCheckpoint = document.getElementById('dash-checkpoint');
const dashStatus = document.getElementById('dash-status');

let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let currentAudio = null; // 🔊 Track current playback
let fadeTimer;

// --- Socket Events ---
socket.on('connect', () => {
    connStatus.innerText = '✅ Web-Server Online';
    connStatus.style.color = '#55efc4';
});

socket.on('disconnect', () => {
    connStatus.innerText = '❌ Web-Server Offline';
    connStatus.style.color = '#ff7675';
});

socket.on('dash_update', (data) => {
    if (data.task) dashTask.innerText = data.task;
    // Removing the old radius/checkpoint from the main status field as they have their own widgets if needed
    if (data.status) dashStatus.innerText = data.status;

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
        memBar.style.width = `${data.memory}%`;
        memVal.innerText = `${Math.round(data.memory)}%`;
        
        memBar.classList.remove('warning', 'critical');
        if (data.memory > 85) {
            memBar.classList.add('critical');
            hasWarning = true;
            warningMsg = "📍 <strong>Gedächtnis fast voll!</strong> Zeit für eine Zusammenfassung oder einen neuen Thread (Historie leeren), um Kontext-Fehler zu vermeiden.";
        } else if (data.memory > 60) {
            memBar.classList.add('warning');
        }
    }

    if (data.step !== undefined && data.max_steps !== undefined) {
        const stepBar = document.getElementById('step-bar');
        const stepVal = document.getElementById('step-val');
        const percent = (data.step / data.max_steps) * 100;
        stepBar.style.width = `${percent}%`;
        stepVal.innerText = `${data.step} / ${data.max_steps}`;

        stepBar.classList.remove('warning', 'critical');
        if (data.step >= data.max_steps - 3) {
            stepBar.classList.add('critical');
            hasWarning = true;
            warningMsg = "⚠️ <strong>Schleifen-Gefahr!</strong> Ich habe fast das Limit an Schritten erreicht. Bitte teile die Aufgabe in kleinere Häppchen auf oder setze einen `checkpoint`.";
        } else if (data.step >= data.max_steps / 2) {
            stepBar.classList.add('warning');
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
        if (intStatus) {
            intStatus.innerText = data.integrity;
            if (data.integrity === 'Exzellent' || data.integrity === 'OK') {
                intStatus.style.color = '#55efc4'; // Green
            } else if (data.integrity.includes('Warnung') || data.integrity.includes('Prüfung')) {
                intStatus.style.color = '#fdcb6e'; // Yellow
            } else {
                intStatus.style.color = '#ff7675'; // Red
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

        socket.emit('set_budget', { input, output });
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
'manager-dashboard': { x: 0, y: 0, w: '100%', h: 'auto' },
'economy-widget': { x: 15, y: 395, w: 330, h: 220 },
'activity-monitor': { x: 15, y: 630, w: 330, h: 160 },
'health-widget': { x: 15, y: 805, w: 330, h: 120 },
'interaction-zone': { x: 0, y: 0, w: '100%', h: 'auto' },
'voice-widget': { x: 0, y: 0, w: '100%', h: 'auto' },
'chat-widget': { x: 0, y: 0, w: '100%', h: '450px' },
'channel-monitor': { x: 0, y: 0, w: '100%', h: '220px' },
'skills-widget': { x: 0, y: 0, w: '100%', h: '220px' },
'report-box': { x: 0, y: 0, w: '400px', h: '400px' }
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
if (confirm("Ganz sicher? Das Standard-Layout wird geladen und überschreibt deine aktuelle Anordnung.")) {
    applyLayout(LAYOUT_DEFAULTS);
    alert("🚀 Standard-Layout wiederhergestellt!");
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
        e.preventDefault();
        startRecording();
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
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
    'report-box'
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
