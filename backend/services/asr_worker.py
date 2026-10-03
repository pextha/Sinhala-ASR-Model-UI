import sys
import os

# 1. Add the external model directory to sys.path so we can import its modules
MODEL_DIR = r"D:\Research\results\sinhala-asr-final-model-v2"
sys.path.insert(0, MODEL_DIR)

from fastapi import FastAPI, UploadFile, File, HTTPException, Request
import subprocess
import uvicorn
import tempfile

from asr_engine import ASREngine
from audio_processor import AudioProcessor

app = FastAPI()

asr_engine = None
audio_processor = None

@app.on_event("startup")
def load_models():
    global asr_engine, audio_processor
    print("[ASR Worker] Loading models into memory...")
    audio_processor = AudioProcessor()
    asr_engine = ASREngine(model_path=MODEL_DIR)
    print("[ASR Worker] Models loaded and ready!")

@app.post("/api/voice/transcribe")
async def transcribe(request: Request):
    global asr_engine, audio_processor
    webm_path = None
    wav_path = None
    try:
        body = await request.body()
        print(f"[ASR Worker] Received audio ({len(body)} bytes)")

        # Save incoming bytes as .webm (browser MediaRecorder format)
        with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp:
            tmp.write(body)
            webm_path = tmp.name

        # Convert webm → 16kHz mono WAV so AudioProcessor can load it.
        # Use the absolute path so the detached worker process never relies on PATH.
        _FFMPEG = (
            r"C:\Users\pathum\AppData\Local\Microsoft\WinGet\Packages"
            r"\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe"
            r"\ffmpeg-9.0-full_build\bin\ffmpeg.exe"
        )
        wav_path = webm_path.replace(".webm", "_converted.wav")
        result = subprocess.run(
            [_FFMPEG, "-y", "-i", webm_path, "-ar", "16000", "-ac", "1", "-f", "wav", wav_path],
            capture_output=True,
            text=True,
        )
        if result.returncode != 0 or not os.path.exists(wav_path):
            raise RuntimeError(
                f"ffmpeg conversion failed (exit {result.returncode}). "
                f"stderr: {result.stderr.strip()}"
            )

        print(f"[ASR Worker] Converted to WAV: {wav_path}")
        audio_data = audio_processor.load_and_preprocess(wav_path)
        transcription = asr_engine.transcribe(audio_data)
        print(f"[ASR Worker] RAW TRANSCRIPT: {transcription!r}")

        # Wav2Vec2 CTC does not give per-sentence confidence; return high mock value
        confidence = 0.95

        return {
            "transcript": transcription,
            "confidence": confidence,
        }
    except Exception as e:
        print(f"[ASR Worker] Error during transcription: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        for p in [webm_path, wav_path]:
            if p and os.path.exists(p):
                try:
                    os.unlink(p)
                except OSError:
                    pass

@app.get("/health")
def health_check():
    return {"status": "ok", "loaded": asr_engine is not None}

if __name__ == "__main__":
    print("[ASR Worker] Starting ASR worker on port 8002...")
    uvicorn.run(app, host="127.0.0.1", port=8002)
