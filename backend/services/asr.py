"""
ASR SERVICE — Wav2Vec2 Sinhala Inference Proxy
==========================================
Spawns a persistent background worker running in the isolated ASR venv
to avoid dependency conflicts (transformers >= 5.0.0 vs Surya's < 4.44.2).
"""

import os
import subprocess
import urllib.request
import urllib.error
import json
import time

_WORKER_URL = "http://127.0.0.1:8002/api/voice/transcribe"

def transcribe_audio(file_bytes: bytes) -> dict:
    """
    Sends audio bytes to the ASR worker, spawning it if necessary.
    Returns: {"transcript": str, "confidence": float}
    """
    # 1. Try to send request.
    # Returns None ONLY on connection errors (worker not running).
    # Raises RuntimeError on HTTP errors (worker running but transcription failed).
    def send_request():
        req = urllib.request.Request(
            _WORKER_URL,
            data=file_bytes,
            headers={'Content-Type': 'audio/webm'},
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=300) as response:
                return json.loads(response.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            # Worker is up but returned an error — surface the real message
            body = e.read().decode('utf-8', errors='replace')
            print(f"[ASR Proxy] Worker returned HTTP {e.code}: {body}")
            raise RuntimeError(f"[ASR Worker] HTTP {e.code}: {body}") from e
        except urllib.error.URLError:
            # Connection refused / not running yet — caller will spawn worker
            return None
            
    out = send_request()
    
    # 2. Spawn if not running
    if out is None:
        print("[ASR Proxy] ASR worker not running. Spawning persistent background worker...")
        script_path = os.path.join(os.path.dirname(__file__), "asr_worker.py")
        python_exe = r"D:\Research\results\sinhala-asr-final-model-v2\.venv\Scripts\python.exe"
        
        if not os.path.exists(python_exe):
            raise RuntimeError(f"ASR Virtual Environment not found at {python_exe}. Please create it and install requirements.")
            
        CREATE_NO_WINDOW = 0x08000000
        DETACHED_PROCESS = 0x00000008
        
        log_file_path = os.path.join(os.path.dirname(__file__), "asr_worker.log")
        log_file = open(log_file_path, "a")
        
        subprocess.Popen(
            [python_exe, script_path], 
            creationflags=DETACHED_PROCESS | CREATE_NO_WINDOW,
            stdout=log_file,
            stderr=subprocess.STDOUT
        )
        
        # Poll until ready
        max_retries = 30
        for i in range(max_retries):
            time.sleep(2)
            print(f"[ASR Proxy] Waiting for ASR worker to load models ({i+1}/{max_retries})...")
            try:
                req = urllib.request.Request("http://127.0.0.1:8002/health")
                with urllib.request.urlopen(req, timeout=5) as response:
                    if response.status == 200:
                        print("[ASR Proxy] Worker is ready!")
                        break
            except urllib.error.URLError:
                pass
        else:
            raise RuntimeError("[ASR Proxy] Failed to start ASR worker after 60 seconds.")
            
        # Retry original request
        out = send_request()
        if out is None:
            raise RuntimeError("[ASR Proxy] Worker started but request failed.")
            
    return out
