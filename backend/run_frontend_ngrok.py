from pyngrok import ngrok
import time

# Use the token from the user's existing script
ngrok.set_auth_token("3HlzS2JcLMX1B62l18B6v9EOQXy_3AkDJxXSQF4LPYmsWxMDa")

print("Opening ngrok tunnel to Vite Frontend (Port 5173)...")
tunnel = ngrok.connect(5173, bind_tls=True)
public_url = tunnel.public_url

print("\n" + "="*60)
print(f"  IPHONE TEST URL: {public_url}")
print(f"  Open Safari on your iPhone and go to that URL.")
print("="*60 + "\n")

try:
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    ngrok.kill()
