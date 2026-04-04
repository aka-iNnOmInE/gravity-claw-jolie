
import * as net from 'net';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from "fs";
import { EventEmitter } from 'events';
import { diagnostics } from './diagnostics.js';
import { config } from './config.js';

export interface VoIPCommand {
  command: 'ping' | 'call' | 'hangup';
  peer_id?: string | number;
  audio_path?: string;
}

export class VoIPManager extends EventEmitter {
  private static instance: VoIPManager;
  private port = 6005;
  private host = '127.0.0.1';
  private sidecarProcess: ChildProcess | null = null;
  private client: any | null = null;
  private socket: net.Socket | null = null;
  private responseHandlers: Map<string, (resp: string) => void> = new Map();

  private constructor() {
    super();
  }

  public static getInstance(): VoIPManager {
    if (!VoIPManager.instance) {
      VoIPManager.instance = new VoIPManager();
    }
    return VoIPManager.instance;
  }

  public setClient(client: any) {
    this.client = client;
    diagnostics.trace("VOIP", 0, "GramJS Client linked to VoIPManager.");
  }

  public async startSidecar(): Promise<void> {
    if (this.sidecarProcess) {
       diagnostics.trace("VOIP", 0, "Sidecar process already tracked in memory.");
       return;
    }

    console.log("🚀 [VOIP] Starting new Python Sidecar (Py3.10)...");
    
    const pythonExe = path.join(process.cwd(), "voip_sidecar", "Scripts", "python.exe");
    const scriptPath = path.join(process.cwd(), "src", "voip_sidecar.py");

    let myId = "";
    if (this.client) {
        try {
            const me = await this.client.getMe();
            myId = me.id.toString();
        } catch (e) {
            console.warn("  ⚠️ [VOIP] Could not get user ID for sidecar.");
        }
    }

    if (!myId && process.env.TELEGRAM_USER_ID) {
        myId = process.env.TELEGRAM_USER_ID;
    }

    let sessionString = (config as any).telegramSession || process.env.TELEGRAM_SESSION_STRING || "";
    if (!sessionString) {
        const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
        if (fs.existsSync(SESSION_FILE)) {
            sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
        }
    }

    const logFile = path.resolve("save", "sidecar.log");
    try { fs.writeFileSync(logFile, ""); } catch(e) {}
    const out = fs.openSync(logFile, 'a');

    this.sidecarProcess = spawn(pythonExe, [scriptPath], {
      cwd: process.cwd(),
      stdio: ['ignore', out, out],
      detached: false,
      env: { 
        ...process.env, 
        TELEGRAM_SESSION_STRING: sessionString,
        TELEGRAM_USER_ID: myId, 
        PYTHONIOENCODING: 'utf-8' 
      }
    });

    this.sidecarProcess.on('exit', (code) => {
      console.log(`📡 [VOIP] Sidecar exited (Code: ${code})`);
      this.sidecarProcess = null;
      this.socket = null;
    });

    // Wait and then connect persistent socket
    let connected = false;
    for (let i = 0; i < 15; i++) {
        await new Promise(r => setTimeout(r, 2000));
        try {
            await this.connectSocket();
            connected = true;
            break;
        } catch (e) {
            console.log(`  ... waiting for sidecar socket (${i+1}/15)`);
        }
    }

    if (connected) {
        console.log("✅ [VOIP] Sidecar and Socket are READY.");
    } else {
        console.error("⚠️ [VOIP] Sidecar failed to connect socket.");
    }
  }

  private connectSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      socket.connect(this.port, this.host, () => {
        this.socket = socket;
        this.socket.on('data', (data) => this.handleData(data));
        this.socket.on('error', (err) => console.error("❌ [VOIP] Socket Error:", err));
        this.socket.on('close', () => {
          this.socket = null;
          console.warn("⚠️ [VOIP] Socket closed.");
        });
        resolve();
      });
      socket.on('error', reject);
    });
  }

  private handleData(data: Buffer) {
    const lines = data.toString().split('\n').filter(l => l.trim());
    for (const line of lines) {
      try {
        const payload = JSON.parse(line);
        if (payload.type === "transcript") {
          this.emit("transcript", payload.user, payload.text);
        } else {
          // It might be a response to a command (if we wrap them in JSON)
          // For now, sidecar still returns raw strings for some commands
          diagnostics.trace("VOIP", 0, `Unknown JSON payload: ${line}`);
        }
      } catch (e) {
        // Raw string response (legacy support for ping/call/hangup)
        const resp = line.trim();
        this.resolveLegacyResponse(resp);
      }
    }
  }

  private legacyResolver: ((resp: string) => void) | null = null;
  private resolveLegacyResponse(resp: string) {
    if (this.legacyResolver) {
      this.legacyResolver(resp);
      this.legacyResolver = null;
    }
  }

  private sendCommand(cmd: VoIPCommand): Promise<string> {
    return new Promise(async (resolve, reject) => {
      if (!this.socket) {
          try { await this.connectSocket(); } catch(e) { return reject(new Error("No sidecar connection")); }
      }

      this.legacyResolver = resolve;
      this.socket!.write(JSON.stringify(cmd));
      
      setTimeout(() => {
        if (this.legacyResolver === resolve) {
          this.legacyResolver = null;
          reject(new Error(`Timeout waiting for ${cmd.command}`));
        }
      }, 10000);
    });
  }

  public async ping(): Promise<boolean> {
    try {
      const response = await this.sendCommand({ command: 'ping' });
      return response === 'pong';
    } catch (e) {
      return false;
    }
  }

  public async makeCall(peerId: string | number, audioPath: string): Promise<string> {
    try {
      if (this.client) {
          try {
              const target = peerId.toString();
              await this.client.sendMessage(target, { 
                  message: "🎙️ **VOICE MODE:** Ich bin im Chat. Sprich mit mir!",
                  parseMode: "markdown"
              });
          } catch (e) {}
      }

      return await this.sendCommand({
        command: 'call',
        peer_id: peerId,
        audio_path: audioPath,
      });
    } catch (e: any) {
      return `Fehler: ${e.message}`;
    }
  }

  public async hangup(peerId: string | number): Promise<string> {
    try {
      return await this.sendCommand({
        command: 'hangup',
        peer_id: peerId,
      });
    } catch (e: any) {
      return `Fehler: ${e.message}`;
    }
  }
}
