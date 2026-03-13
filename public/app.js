const socket = io();
const micBtn = document.getElementById('mic-btn');
const orbBox = document.getElementById('orb-box');
const aiDisplay = document.getElementById('ai-display');
const userDisplay = document.getElementById('user-display');
const outputBox = document.getElementById('output');
const connStatus = document.getElementById('conn-status');

let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let fadeTimer;

// --- Socket Events ---
socket.on('connect', () => {
    connStatus.innerText = '✅ Online & Verbunden';
    connStatus.style.color = '#55efc4';
});

socket.on('disconnect', () => {
    connStatus.innerText = '❌ Verbindung unterbrochen';
    connStatus.style.color = '#ff7675';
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
    aiDisplay.innerText = data.text;
    
    // Play Audio
    const audio = new Audio("data:audio/mp3;base64," + data.audio);
    audio.play();

    // Auto-hide output after 30 seconds
    if (fadeTimer) clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
        outputBox.classList.remove('visible');
    }, 30000); // 30 seconds
});

socket.on('error', (data) => {
    alert("Fehler: " + data.message);
    orbBox.classList.remove('listening', 'thinking');
});

// --- Audio Logic ---
async function startRecording() {
    if (isRecording) return;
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
