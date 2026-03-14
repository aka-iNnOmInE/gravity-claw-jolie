const socket = io();
const micBtn = document.getElementById('mic-btn');
const orbBox = document.getElementById('orb-box');
const aiDisplay = document.getElementById('ai-display');
const userDisplay = document.getElementById('user-display');
const outputBox = document.getElementById('output');
const connStatus = document.getElementById('conn-status');
const reportBox = document.getElementById('report-box');
const reportContent = document.getElementById('report-content');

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
    
    // 🛑 Stop any current audio before playing new one
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    // Play Audio
    currentAudio = new Audio("data:audio/mp3;base64," + data.audio);
    currentAudio.play();
    currentAudio.onended = () => { currentAudio = null; };

    // Auto-hide main chat output after 30 seconds
    if (fadeTimer) clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
        outputBox.classList.remove('visible');
    }, 30000); 
});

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
async function startRecording() {
    if (isRecording) return;
    
    // 🛑 Interaction Interruption: Stop audio when user starts speaking
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }

    isRecording = true;
    audioChunks = [];
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = async () => {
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

// --- Draggable Logic ---
let isDragging = false;
let currentX;
let currentY;
let initialX;
let initialY;
let xOffset = 0;
let yOffset = 0;

const dragHandle = reportBox.querySelector('h2');

function setTranslate(xPos, yPos, el) {
    el.style.transform = "translate3d(" + xPos + "px, " + yPos + "px, 0)";
}

function dragStart(e) {
    if (e.type === "touchstart") {
        initialX = e.touches[0].clientX - xOffset;
        initialY = e.touches[0].clientY - yOffset;
    } else {
        initialX = e.clientX - xOffset;
        initialY = e.clientY - yOffset;
    }

    if (e.target === dragHandle || dragHandle.contains(e.target)) {
        isDragging = true;
    }
}

function dragEnd(e) {
    initialX = currentX;
    initialY = currentY;
    isDragging = false;
}

function drag(e) {
    if (isDragging) {
        e.preventDefault();
        if (e.type === "touchmove") {
            currentX = e.touches[0].clientX - initialX;
            currentY = e.touches[0].clientY - initialY;
        } else {
            currentX = e.clientX - initialX;
            currentY = e.clientY - initialY;
        }

        xOffset = currentX;
        yOffset = currentY;
        setTranslate(currentX, currentY, reportBox);
    }
}

dragHandle.addEventListener("touchstart", dragStart, false);
window.addEventListener("touchend", dragEnd, false);
window.addEventListener("touchmove", drag, false);

dragHandle.addEventListener("mousedown", dragStart, false);
window.addEventListener("mouseup", dragEnd, false);
window.addEventListener("mousemove", drag, false);
