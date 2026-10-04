from fastapi import APIRouter, UploadFile, File, HTTPException
from models import TranscribeResponse
from services import asr

router = APIRouter(prefix="/api/voice", tags=["voice"])

ALLOWED_AUDIO_TYPES = {
    "audio/wav", "audio/wave", "audio/x-wav",
    "audio/mpeg", "audio/mp3", "audio/ogg",
    "audio/webm", "audio/mp4", "audio/aac",
    "audio/x-m4a", "audio/m4a", "audio/3gpp",
    "application/octet-stream",  # generic fallback
}

def normalize_content_type(ct: str | None) -> str:
    if not ct:
        return "audio/webm"
    return ct.split(";")[0].strip().lower()

def is_allowed_audio(ct: str | None) -> bool:
    if not ct:
        return True
    base = normalize_content_type(ct)
    return (
        base in ALLOWED_AUDIO_TYPES
        or base.startswith("audio/")
        or "webm" in base
        or "octet-stream" in base
    )


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(file: UploadFile = File(...)):
    """
    ⭐ ASR endpoint — currently returns stub response.
    Connect your model in backend/services/asr.py.
    """
    if not is_allowed_audio(file.content_type):
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported audio type: {file.content_type}. "
                   f"Supported: wav, mp3, ogg, webm, aac, mp4"
        )

    audio_bytes = await file.read()
    if len(audio_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    base_type = normalize_content_type(file.content_type)
    result = asr.transcribe_audio(audio_bytes, content_type=base_type)

    return TranscribeResponse(
        success=True,
        transcript=result["transcript"],
        language="si",
        confidence=result.get("confidence"),
        message="ASR stub response — connect your model in backend/services/asr.py",
    )

from fastapi import Form
from models import VoiceExtractionRequest, VoiceExtractionResponse
from services.voice_nlp import extract_answer_from_voice

@router.post("/extract", response_model=VoiceExtractionResponse)
async def extract_voice_answer(req: VoiceExtractionRequest):
    """
    Extracts and formalizes a voice answer using Gemini API.
    """
    result = extract_answer_from_voice(req.field_label, req.raw_asr_text)
    if "error" in result:
        return VoiceExtractionResponse(
            success=False,
            answer="",
            message=result["error"]
        )
    return VoiceExtractionResponse(
        success=True,
        answer=result.get("answer", "")
    )

@router.post("/fill")
async def voice_fill(
    field_label: str = Form(...),
    file: UploadFile = File(...)
):
    """
    End-to-end voice fill: ASR -> NLP -> OCR-like structure.
    """
    try:
        if not is_allowed_audio(file.content_type):
            raise HTTPException(415, detail=f"Unsupported audio type: {file.content_type}")

        audio_bytes = await file.read()
        if len(audio_bytes) == 0:
            raise HTTPException(400, detail="Empty audio.")

        base_type = normalize_content_type(file.content_type)
        print(f"[Voice Fill] Received {len(audio_bytes)} bytes ({base_type}) for field: {field_label}")
        
        # 1. ASR
        asr_res = asr.transcribe_audio(audio_bytes, content_type=base_type)
        raw_text = asr_res.get("transcript", "") if asr_res else ""
        confidence = asr_res.get("confidence", 0.0) if asr_res else 0.0
        print(f"[Voice Fill] ASR raw transcript: {raw_text!r}")
        
        if not raw_text or not raw_text.strip():
            return {
                "success": False,
                "message": "හඬ පැහැදිලිව ඇසුණේ නැත. කරුණාකර මයික්‍රෆෝනයට ළංවී පැහැදිලිව කතා කරන්න. (No speech detected. Please speak closer to the mic.)",
                "raw_text": "",
                "field_details": [
                    {
                        "field_label_si": field_label,
                        "field_label_en": field_label,
                        "field_value": "",
                        "confidence": 0.0
                    }
                ]
            }
        
        # 2. NLP Extraction
        nlp_res = extract_answer_from_voice(field_label, raw_text)
        final_value = nlp_res.get("answer", "") if "error" not in nlp_res else ""
        if not final_value and raw_text.strip():
            final_value = raw_text.strip()
        print(f"[Voice Fill] Extracted value: {final_value!r}")
        
        # 3. OCR-like Structure
        return {
            "success": True,
            "raw_text": raw_text,
            "field_details": [
                {
                    "field_label_si": field_label,
                    "field_label_en": field_label,
                    "field_value": final_value,
                    "confidence": confidence
                }
            ]
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"[Voice Fill ERROR]: {e}")
        return {
            "success": False,
            "message": f"හඬ හඳුනාගැනීම අසාර්ථක විය: {str(e)}",
            "raw_text": "",
            "field_details": [
                {
                    "field_label_si": field_label,
                    "field_label_en": field_label,
                    "field_value": "",
                    "confidence": 0.0
                }
            ]
        }
