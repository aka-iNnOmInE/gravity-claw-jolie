
import * as net from 'net';
import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from "fs";
import { diagnostics } from './diagnostics.js';
import { config } from './config.js';

export interface VoIPCommand {
  command: 'ping' | 'call' | 'hangup';
  peer_id?: string | number;
  audio_path?: string;
}

export class VoIPManager {
  private static instance: VoIPManager;
  private port = 6005;
  private host = '127.0.0.1';
  private sidecarProcess: ChildProcess | null = null;
  private client: any | null = null; // Store GramJS client here

  private constructor() {}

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

  public getClient() {
    return this.client;
  }

  public async startSidecar(): Promise<void> {
    if (this.sidecarProcess) {
       diagnostics.trace("VOIP", 0, "Sidecar process already tracked in memory.");
       return;
    }

    console.log("🚀 [VOIP] Checking for existing sidecar...");
    const isAlive = await this.ping();
    if (isAlive) {
      console.log("✅ [VOIP] Sidecar already responding.");
      return;
    }

    console.log("🚀 [VOIP] Starting new Python Sidecar (Py3.10)...");
    
    const pythonExe = path.join(process.cwd(), "voip_sidecar", "Scripts", "python.exe");
    const scriptPath = path.join(process.cwd(), "src", "voip_sidecar.py");

    // Get my ID from the cached client to pass to the sidecar
    let myId = "";
    if (this.client) {
        try {
            const me = await this.client.getMe();
            myId = me.id.toString();
        } catch (e) {
            console.warn("  ⚠️ [VOIP] Could not get user ID for sidecar, using fallback or env.");
        }
    }

    if (!myId && process.env.TELEGRAM_USER_ID) {
        myId = process.env.TELEGRAM_USER_ID;
    }

    // 🛡️ Fix #3: Robust session string retrieval (Opus missed the file fallback)
    let sessionString = (config as any).telegramSession || process.env.TELEGRAM_SESSION_STRING || "";
    if (!sessionString) {
        const SESSION_FILE = path.join(process.cwd(), "save", "session_string.txt");
        if (fs.existsSync(SESSION_FILE)) {
            sessionString = fs.readFileSync(SESSION_FILE, "utf-8").trim();
            diagnostics.trace("VOIP", 0, "Session string loaded from save/session_string.txt");
        }
    }

    // Clear old log
    const logFile = path.resolve("save", "sidecar.log");
    try { fs.writeFileSync(logFile, ""); } catch(e) {}

    const out = fs.openSync(logFile, 'a');

    console.log(`🚀 [VOIP] Sending UserID to Sidecar: ${myId}`);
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

    this.sidecarProcess.on('error', (err) => {
      console.error("❌ [VOIP] Sidecar spawn error:", err);
      this.sidecarProcess = null;
    });

    this.sidecarProcess.on('exit', (code) => {
      console.log(`📡 [VOIP] Sidecar exited (Code: ${code})`);
      this.sidecarProcess = null;
    });

    // Wait for boot and verify (up to 30 seconds)
    for (let i = 0; i < 15; i++) {
        await new Promise(r => setTimeout(r, 2000));
        if (await this.ping()) {
            console.log("✅ [VOIP] Sidecar is READY.");
            return;
        }
        console.log(`  ... waiting for sidecar (${i+1}/15)`);
    }
    
    console.error("⚠️ [VOIP] Sidecar failed to respond after startup.");
  }

  private sendCommand(cmd: VoIPCommand): Promise<string> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (client) client.destroy();
        reject(new Error(`VoIP sidecar timeout (${cmd.command}) after 10s`));
      }, 10000);

      const client = new net.Socket();
      client.connect(this.port, this.host, () => {
        client.write(JSON.stringify(cmd));
      });

      client.on('data', (data) => {
        clearTimeout(timeout);
        const response = data.toString();
        resolve(response);
        client.destroy();
      });

      client.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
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
      // 1. Check if sidecar is listening
      const ping = await this.sendCommand({ command: 'ping' }).catch(() => "error");
      if (ping !== "pong") {
          return "Fehler: Sidecar nicht bereit (Verbindung verweigert)";
      }

      // 2. Proactive invitation from main bot (only if sidecar IS ready)
      if (this.client) {
          try {
              const target = peerId.toString();
              await this.client.sendMessage(target, { 
                  message: "🎙️ **LIVE-ANRUF:** Ich starte die Übertragung... Bitte treten Sie dem Video-Chat bei.",
                  parseMode: "markdown"
              });
              diagnostics.trace("VOIP", 0, `Invitation sent to ${target}`);
          } catch (e) {
              diagnostics.trace("VOIP", 0, `Failed to send invitation: ${e}`);
          }
      }

      const response = await this.sendCommand({
        command: 'call',
        peer_id: peerId,
        audio_path: audioPath,
      });
      
      if (response.startsWith("error: private_chat_restriction")) {
          return "LIMIT: Direkt-Anrufe eingeschränkt. Nutze Gruppen für Live-Audio.";
      }
      
      return response;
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
