from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class RecordCreate(BaseModel):
    name: str = "Unknown"
    region: str = "Unknown"
    raw_transcript: Optional[str] = None
    current_residence: Optional[str] = None
    work_location: Optional[str] = None
    occupation: Optional[str] = None
    status: str = "pending"
    source: str = "voice"
    form_data_json: Optional[str] = None


class RecordUpdate(BaseModel):
    name: Optional[str] = None
    region: Optional[str] = None
    raw_transcript: Optional[str] = None
    current_residence: Optional[str] = None
    work_location: Optional[str] = None
    occupation: Optional[str] = None
    status: Optional[str] = None
    form_data_json: Optional[str] = None


class RecordResponse(BaseModel):
    id: int
    name: str
    region: str
    raw_transcript: Optional[str] = None
    current_residence: Optional[str] = None
    work_location: Optional[str] = None
    occupation: Optional[str] = None
    status: str
    source: str
    form_data_json: Optional[str] = None
    created_at: str


class TranscribeResponse(BaseModel):
    success: bool
    transcript: str
    language: str = "si"
    confidence: Optional[float] = None
    message: Optional[str] = None


class FieldDetail(BaseModel):
    field_number: Optional[str] = None
    field_label_si: Optional[str] = None
    field_label_ta: Optional[str] = None
    field_label_en: Optional[str] = None
    field_value: str = ""
    confidence: float = 0.0
    bbox: Optional[list[int]] = None   # [x, y, w, h]
    script: str = "unknown"            # "sinhala", "english", or "unknown"


class ScanResponse(BaseModel):
    success: bool
    field_count: int
    raw_text: str
    detected_fields: list[str]
    message: Optional[str] = None
    error: Optional[str] = None
    confidence: Optional[float] = None
    field_details: Optional[list[FieldDetail]] = None
    engine: Optional[str] = None       # "trocr" or "tesseract"


class StatsResponse(BaseModel):
    total_voice_records: int
    total_forms_scanned: int
    pending_count: int
    synced_count: int


class VoiceExtractionRequest(BaseModel):
    field_label: str
    raw_asr_text: str

class VoiceExtractionResponse(BaseModel):
    success: bool
    answer: str
    message: Optional[str] = None
