import os
import asyncio
from telethon import TelegramClient
from telethon.sessions import StringSession
from dotenv import load_dotenv

load_dotenv()

API_ID = os.getenv('TELEGRAM_API_ID')
API_HASH = os.getenv('TELEGRAM_API_HASH')

async def main():
    print("🚀 Starting Telethon Login Bridge...")
    # We use StringSession to get the key easily at the end
    client = TelegramClient(StringSession(), int(API_ID), API_HASH)
    
    await client.start()
    
    # After login, extract the data
    me = await client.get_me()
    print(f"✅ Logged in as: {me.first_name} ({me.id})")
    
    # Get the raw session info
    session_str = client.session.save()
    dc_id = client.session.dc_id
    server_address = client.session.server_address
    port = client.session.port
    auth_key = client.session.auth_key.key.hex()
    
    print("\n--- Telethon Session Details ---")
    print(f"DC ID: {dc_id}")
    print(f"Address: {server_address}")
    print(f"Port: {port}")
    # We don't print the full key for security, but the script will save it
    
    print("\n--- GramJS Compatibility JSON ---")
    print("{")
    print(f'  "dcId": {dc_id},')
    print(f'  "serverAddress": "{server_address}",')
    print(f'  "port": {port},')
    print(f'  "authKeyHex": "{auth_key}"')
    print("}")
    
    # Also save to file
    with open("save/telethon_session.txt", "w") as f:
        f.write(session_str)
        
    print("\n👋 Telethon Bridge complete. Session saved to save/telethon_session.txt")
    await client.disconnect()

if __name__ == '__main__':
    asyncio.run(main())
