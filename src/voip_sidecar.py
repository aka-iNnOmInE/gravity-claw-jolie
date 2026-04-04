import os
import sys
import asyncio
import traceback
import json
import base64
import struct
import tempfile
import wave
import numpy as np
from pyrogram import Client
from pytgcalls import GroupCallFactory
from pytgcalls.types import GroupCallRaw
from faster_whisper import WhisperModel
from dotenv import load_dotenv

load_dotenv()

# 🧠 Transcription Factory (Local STT)
STT_MODEL_SIZE = os.getenv("STT_MODEL_SIZE", "tiny")
stt_model = WhisperModel(STT_MODEL_SIZE, device="cpu", compute_type="int8")

def log(msg):
    with open("save/sidecar.log", "a", encoding="utf-8") as f:
        f.write(f"[{asyncio.get_event_loop().time()}] {msg}\n")

# 🎙️ Audio Buffers (per user_id)
user_buffers = {}
BUFFER_LIMIT = 48000 * 2 * 10 # 10 seconds of raw PCM @ 48kHz
TRANSCRIPTION_INTERVAL = 3.0 # seconds

def convert_session(session_str, user_id):
    """ Converts GramJS/Telethon string to Pyrogram 2.0 format """
    try:
        if session_str.startswith("1"):
            session_str = session_str[1:]
        data = base64.b64decode(session_str + '=' * (len(session_str) % 4))
        if len(data) > 270: 
            dc_id = data[1] if data[0] == 1 else data[0]
        else: dc_id = data[0]
        auth_key = data[-256:]
        clean_uid = int(str(user_id).strip())
        api_id = int(os.environ.get("TELEGRAM_API_ID", 0))
        packed_data = struct.pack(">BI?256sQ?", dc_id, api_id, False, auth_key, clean_uid, False)
        return base64.urlsafe_b64encode(packed_data).decode("ascii").replace("=", "")
    except Exception as e:
        log(f"[SIDECAR] Conv Error: {e}")
        return None

async def transcribe_buffer(user_name, pcm_data, writer):
    if not pcm_data: return
    try:
        # 1. Convert to numpy array (S16 PCM)
        audio_np = np.frombuffer(pcm_data, dtype=np.int16).astype(np.float32) / 32768.0
        
        # 2. Resample from 48kHz to 16kHz (take every 3rd sample if audio is mono 48k)
        # Standard Telegram/pytgcalls raw is 48k mono
        audio_16k = audio_np[::3]
        
        # 3. Transcribe
        segments, _ = stt_model.transcribe(audio_16k, beam_size=5, language="de")
        text = "".join([s.text for s in segments]).strip()
        
        if text and len(text) > 2:
            log(f"[STT] {user_name}: {text}")
            msg = json.dumps({"type": "transcript", "user": user_name, "text": text}) + "\n"
            writer.write(msg.encode())
            await writer.drain()
    except Exception as e:
        log(f"[STT] Proxy Error: {e}")

async def main():
    api_id = os.getenv("TELEGRAM_API_ID")
    api_hash = os.getenv("TELEGRAM_API_HASH")
    session_str = os.getenv("TELEGRAM_SESSION_STRING")
    user_id = os.getenv("TELEGRAM_USER_ID")

    try:
        log("[SIDECAR] Init v8.5 (Whisper Engine v1.2)")
        if not all([api_id, api_hash, session_str, user_id]): return

        pyro_session = convert_session(session_str, user_id)
        app = Client("voip_sidecar_pyro", api_id=int(api_id), api_hash=api_hash, session_string=pyro_session, in_memory=True)
        await app.start()
        
        factory = GroupCallFactory(app)
        active_calls = {}
        connected_writer = None

        async def audio_processing_loop():
            nonlocal connected_writer
            while True:
                await asyncio.sleep(TRANSCRIPTION_INTERVAL)
                if not connected_writer: continue
                # Process all users with buffers
                for uid, buffer in list(user_buffers.items()):
                    if len(buffer) > 4000: # Enough for a word
                        pcm_to_process = bytes(buffer)
                        user_buffers[uid] = bytearray()
                        # Get user name if possible
                        try:
                            user = await app.get_users(uid)
                            name = user.first_name or "User"
                        except: name = f"User_{uid}"
                        
                        await transcribe_buffer(name, pcm_to_process, connected_writer)

        asyncio.create_task(audio_processing_loop())

        async def handle_cmd(reader, writer):
            nonlocal connected_writer
            connected_writer = writer
            try:
                while True:
                    data = await reader.read(4096)
                    if not data: break
                    msg = json.loads(data.decode())
                    cmd = msg.get("command") or msg.get("cmd")
                    
                    if cmd == "ping":
                        writer.write(b"pong")
                        await writer.drain()
                        continue

                    if cmd == "call":
                        peer_id = msg.get("peer_id")
                        try: target_id = int(peer_id)
                        except: target_id = peer_id
                        
                        # Use raw call for listening
                        gc = factory.get_group_call() # Full duplex
                        active_calls[target_id] = gc

                        # 👂 Capture Raw Audio
                        # Note: pytgcalls 0.17+ uses on_raw_audio, v2.0 uses different approach
                        # Assuming v2.0/v3.0 where raw capture is per-participant
                        @gc.on_raw_audio
                        async def on_raw(client, user_id, raw_data):
                            if user_id not in user_buffers: user_buffers[user_id] = bytearray()
                            user_buffers[user_id].extend(raw_data)
                            if len(user_buffers[user_id]) > BUFFER_LIMIT:
                                user_buffers[user_id] = user_buffers[user_id][-BUFFER_LIMIT:]

                        if not gc.is_connected:
                            await gc.start(target_id)
                            await gc.set_is_mute(False)
                            writer.write(b"ok: call started")
                        else:
                            writer.write(b"ok: active")
                        await writer.drain()

                    elif cmd == "hangup":
                        peer_id = msg.get("peer_id")
                        try: target = int(peer_id)
                        except: target = peer_id
                        if target in active_calls:
                            await active_calls[target].stop()
                            active_calls.pop(target)
                            writer.write(b"ok: hung up")
                        else:
                            writer.write(b"error: no call")
                        await writer.drain()

            except Exception as e: log(f"[SIDECAR] CMD ERR: {e}")
            finally: 
                connected_writer = None
                writer.close()

        server = await asyncio.start_server(handle_cmd, '127.0.0.1', 6005)
        log("[SIDECAR] Port 6005 LSN.")
        async with server: await server.serve_forever()

    except Exception as e: log(f"[SIDECAR] CRITICAL: {traceback.format_exc()}")


if __name__ == "__main__":
    try:
        if not os.path.exists("save"): os.makedirs("save")
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
    except Exception as e:
        log(f"[SIDECAR] CRITICAL BOOT: {e}")
