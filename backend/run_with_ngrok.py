"""
Run this script instead of uvicorn directly.
It starts the FastAPI backend AND creates a public ngrok URL
that your Android phone can access from anywhere.

Usage:
    python run_with_ngrok.py

After running, you'll see:
    🌐 Public URL: https://xxxx-xx-xx.ngrok-free.app
    
Copy that URL and update NGROK_URL in frontend/src/api.js
"""

import subprocess
import sys
import time
from pyngrok import ngrok, conf

# ── ngrok auth token (free account) ─────────────────────────────────────────
# If you get an error about auth, sign up free at https://ngrok.com
# then run: ngrok authtoken YOUR_TOKEN
# Or paste your token below:
NGROK_AUTH_TOKEN = "3HlzS2JcLMX1B62l18B6v9EOQXy_3AkDJxXSQF4LPYmsWxMDa"  # Leave empty if already configured, or paste token here
# ─────────────────────────────────────────────────────────────────────────────

PORT = 8000

if NGROK_AUTH_TOKEN:
    ngrok.set_auth_token(NGROK_AUTH_TOKEN)

print("Starting backend server...")
print("Opening ngrok tunnel...")

# Open ngrok tunnel to port 8000
tunnel = ngrok.connect(PORT, bind_tls=True)
public_url = tunnel.public_url

print("\n" + "="*60)
print(f"  Public URL: {public_url}")
print(f"  On your phone, open: {public_url}")
print("="*60)
print(f"\n  Now update frontend/src/api.js:")
print(f'     const NGROK_URL = "{public_url}";')
print("="*60 + "\n")

# Start uvicorn
try:
    subprocess.run([
        sys.executable, "-m", "uvicorn",
        "main:app",
        "--host", "0.0.0.0",
        "--port", str(PORT),
        "--reload"
    ])
except KeyboardInterrupt:
    print("\n🛑 Shutting down...")
    ngrok.disconnect(public_url)
    ngrok.kill()
