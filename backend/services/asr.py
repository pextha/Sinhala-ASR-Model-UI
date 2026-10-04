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

def transcribe_audio(file_bytes: bytes, content_type: str = "audio/webm") -> dict:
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
            headers={'Content-Type': content_type or 'audio/webm'},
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
    
    # 2. Spawn if not running locally, or use Gemini cloud fallback
    if out is None:
        python_exe = r"D:\Research\results\sinhala-asr-final-model-v2\.venv\Scripts\python.exe"
        if os.path.exists(python_exe):
            print("[ASR Proxy] ASR worker not running. Spawning persistent background worker...")
            script_path = os.path.join(os.path.dirname(__file__), "asr_worker.py")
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
                print("[ASR Proxy] Failed to start local ASR worker after 60 seconds. Checking cloud fallback...")
                
            # Retry original request
            out = send_request()

        # Cloud fallback for Railway / cloud deployments using Gemini
        if out is None:
            if os.environ.get("GEMINI_API_KEY"):
                print("[ASR] Using cloud Gemini transcription fallback...")
                return transcribe_with_gemini(file_bytes, content_type=content_type)
            raise RuntimeError("ASR worker unavailable and GEMINI_API_KEY is not configured.")
            
    return out


def transcribe_with_gemini(file_bytes: bytes, content_type: str = "audio/webm") -> dict:
    """
    Cloud fallback: Transcribe Sinhala audio directly using Gemini Multimodal Audio.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("No ASR worker and GEMINI_API_KEY is not set.")
    
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    
    base_ct = (content_type or "").split(";")[0].strip().lower()
    mime_type = "audio/webm"
    if file_bytes.startswith(b"RIFF"):
        mime_type = "audio/wav"
    elif file_bytes.startswith(b"\xff\xfb") or file_bytes.startswith(b"ID3"):
        mime_type = "audio/mp3"
    elif file_bytes.startswith(b"OggS"):
        mime_type = "audio/ogg"
    elif file_bytes.startswith(b"\x1a\x45\xdf\xa3"):
        mime_type = "audio/webm"
    elif file_bytes[4:8] == b"ftyp" or file_bytes.startswith(b"\x00\x00\x00"):
        mime_type = "audio/mp4"
    elif file_bytes.startswith(b"\xff\xf1") or file_bytes.startswith(b"\xff\xf9"):
        mime_type = "audio/aac"
    elif base_ct in {"audio/wav", "audio/mp3", "audio/ogg", "audio/webm", "audio/mp4", "audio/aac", "audio/flac"}:
        mime_type = base_ct
    elif "mp4" in base_ct or "m4a" in base_ct:
        mime_type = "audio/mp4"

    if len(file_bytes) < 1000:
        print(f"[ASR] Audio file too short ({len(file_bytes)} bytes). Skipping API call.")
        return {"transcript": "", "confidence": 0.0}

    prompt = (
        "You are an expert Sinhala speech recognition (ASR) system. "
        "Listen carefully to this audio recording and transcribe everything spoken accurately into Sinhala text. "
        "Rules:\n"
        "1. Transcribe spoken Sinhala speech into Sinhala script (Unicode).\n"
        "2. If English names, dates, numbers, or acronyms (e.g. NIC, ID, January, 2024) are spoken, transcribe them clearly in standard format.\n"
        "3. Do NOT translate into English. Keep the spoken meaning in Sinhala.\n"
        "4. Ignore background noise or mic clicks.\n"
        "5. Output ONLY the transcription text. No explanation, quotes, or timestamps."
    )

    models_to_try = ['gemini-3.5-flash-lite', 'gemini-3.5-flash']
    last_err = None
    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=[
                    types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
                    prompt
                ]
            )
            text = (response.text or "").strip().strip('"\'')
            if text.lower() in {"<noise>", "<silence>", "noise", "silence", "00:00", "0:00", "[noise]", "[silence]"}:
                text = ""
            if text:
                return {
                    "transcript": text,
                    "confidence": 0.95
                }
        except Exception as e:
            last_err = e
            print(f"[ASR] Error transcribing with {model_name}: {e}")
            continue

    print(f"[ASR] No speech detected or models returned empty/failed: {last_err}")
    return {"transcript": "", "confidence": 0.0}
