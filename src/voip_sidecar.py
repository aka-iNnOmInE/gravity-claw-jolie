import os
import sys
import asyncio
import traceback
import json
import base64
import struct
from pyrogram import Client
from pytgcalls import GroupCallFactory
from dotenv import load_dotenv

load_dotenv()

def log(msg):
    with open("save/sidecar.log", "a", encoding="utf-8") as f:
        f.write(f"[{asyncio.get_event_loop().time()}] {msg}\n")

def convert_session(session_str, user_id):
    """ Converts GramJS/Telethon string to Pyrogram 2.0 format """
    try:
        # GramJS strings use standard base64 and have a '1' prefix
        if session_str.startswith("1"):
            session_str = session_str[1:]
            
        data = base64.b64decode(session_str + '=' * (len(session_str) % 4))
        log(f"[SIDECAR] Decoded Data Len: {len(data)}")
        
        # Determine DC ID based on GramJS version
        # v1: [version (1 byte)][dc_id (1 byte)]...
        # v4: [dc_id (1 byte)][ip_len (1 byte)]...
        if len(data) > 270: # Likely v1 or v4 with Auth Key at end
            # Try to be smart about DC ID
            if data[0] == 1: dc_id = data[1]
            else: dc_id = data[0]
        else:
            dc_id = data[0]
        
        # In GramJS (StringSession), the AuthKey is the LAST 256 bytes.
        auth_key = data[-256:]
        
        # Clean User ID (remove spaces, ensure int)
        clean_uid = int(str(user_id).strip())
        
        log(f"[SIDECAR] Conv: DC={dc_id}, UserID={clean_uid}")
        api_id = int(os.environ.get("TELEGRAM_API_ID", 0))
        # Pyrogram v3 session format: [1 byte version] + packed[dc_id(B), api_id(I), test(肆), auth(256s), user(Q), bot(肆)] = 272 bytes total
        # The unpacked part (271 bytes) starts at index 1.
        packed_data = struct.pack(">BI?256sQ?", dc_id, api_id, False, auth_key, clean_uid, False)
        
        log(f"[SIDECAR] Pyro Data Len: {len(packed_data)}")
        return base64.urlsafe_b64encode(packed_data).decode("ascii").replace("=", "")
    except Exception as e:
        log(f"[SIDECAR] Session Conversion Error: {e}")
        return None

async def main():
    api_id = os.getenv("TELEGRAM_API_ID")
    api_hash = os.getenv("TELEGRAM_API_HASH")
    session_str = os.getenv("TELEGRAM_SESSION_STRING")
    user_id = os.getenv("TELEGRAM_USER_ID")

    try:
        log("[SIDECAR] Init v7.0 (Pyrogram Hybrid)")
        if not all([api_id, api_hash, session_str, user_id]):
            log(f"[SIDECAR] FATAL: Missing credentials (API_ID: {bool(api_id)}, HASH: {bool(api_hash)}, SESSION: {bool(session_str)}, USER: {bool(user_id)})")
            return

        pyro_session = convert_session(session_str, user_id)
        if not pyro_session:
            log("[SIDECAR] FATAL: Could not generate Pyrogram session")
            return

        app = Client(
            "voip_sidecar_pyro", 
            api_id=int(api_id), 
            api_hash=api_hash, 
            session_string=pyro_session,
            in_memory=True,
            device_model="GravityClaw-Signaling",
            system_version="Linux-Bridge"
        )
        
        log("[SIDECAR] Connecting Pyrogram...")
        await app.start()
        me = await app.get_me()
        log(f"[SIDECAR] Pyrogram Connected: {me.first_name} (ID: {me.id})")

        factory = GroupCallFactory(app)
        active_calls = {}

        async def handle_cmd(reader, writer):
            try:
                data = await reader.read(4096)
                if not data: return
                msg = json.loads(data.decode())
                cmd = msg.get("command") or msg.get("cmd")
                
                if cmd == "ping":
                    writer.write(b"pong")
                    await writer.drain()
                    writer.close()
                    return

                if cmd == "call":
                    peer_id = msg.get("peer_id")
                    file_path = msg.get("audio_path")
                    try: target_id = int(peer_id)
                    except: target_id = peer_id
                    
                    log(f"[SIDECAR] CMD: CALL -> {target_id}")
                    if target_id not in active_calls:
                        gc = factory.get_file_group_call(file_path)
                        active_calls[target_id] = gc
                    else:
                        gc = active_calls[target_id]
                    
                    if not gc.is_connected:
                        try:
                            log(f"[SIDECAR] Joining call...")
                            await gc.start(target_id)
                            await gc.set_is_mute(False)
                            log(f"[SIDECAR] ACTIVE and UNMUTED.")
                            response = "ok: call started"
                        except Exception as e:
                            log(f"[SIDECAR] Signaling Failure: {e}")
                            response = f"error: {e}"
                    else:
                        response = "ok: active"
                    
                    writer.write(response.encode())
                    await writer.drain()
                    writer.close()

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
                    writer.close()

            except Exception as e:
                log(f"[SIDECAR] CMD ERR: {e}")
                try: writer.close()
                except: pass

        server = await asyncio.start_server(handle_cmd, '127.0.0.1', 6005)
        log("[SIDECAR] Port 6005 LSN.")
        async with server:
            await server.serve_forever()

    except Exception as e:
        log(f"[SIDECAR] CRITICAL: {traceback.format_exc()}")

if __name__ == "__main__":
    try:
        if not os.path.exists("save"): os.makedirs("save")
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
