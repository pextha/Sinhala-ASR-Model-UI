import os
import time
import json
import PIL.Image
import io
from google import genai
from pydantic import BaseModel
from typing import Optional
from models import ScanResponse, FieldDetail

class StructuredField(BaseModel):
    field_number: str
    field_label_si: str
    field_label_ta: str
    field_label_en: str
    field_value: str

class FormResponse(BaseModel):
    fields: list[StructuredField]

def analyze_image_with_gemini(image_bytes: bytes) -> dict:
    """
    Analyzes a form image using Gemini API to extract structured fields.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return {"error": "GEMINI_API_KEY environment variable is not set."}

    client = genai.Client(api_key=api_key)
    img = PIL.Image.open(io.BytesIO(image_bytes))
    
    prompt = (
        "Extract all the text from this image and group it into logical form fields. "
        "Forms often have trilingual labels (Sinhala, Tamil, English) for the same field. "
        "Group all labels that belong to the SAME logical field into a single object. "
        "If a language is missing, use an empty string. "
        "If the user has written a value/answer for the field, extract it into field_value, otherwise use an empty string. "
        "If there is a field number (e.g. '1.', '2', '(A)'), put it in field_number, otherwise empty string."
    )
    
    models_to_try = ['gemini-3.5-flash-lite', 'gemini-3.5-flash']
    raw_text = None
    last_error = None

    for model_name in models_to_try:
        max_retries = 2
        delays = [2.0, 4.0]
        for attempt in range(max_retries + 1):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=[prompt, img],
                    config={
                        'http_options': {'timeout': 90000},
                        'response_mime_type': 'application/json',
                        'response_schema': FormResponse,
                    }
                )
                raw_text = response.text.strip()
                break
            except Exception as e:
                err_str = str(e)
                last_error = e
                if "429" in err_str:
                    print(f"[CLOUD_OCR] Model {model_name} quota exceeded (429). Switching to fallback model...")
                    break
                elif ("503" in err_str or "time" in err_str.lower()) and attempt < max_retries:
                    wait_time = delays[attempt]
                    print(f"[CLOUD_OCR] Gemini API busy/timeout ({err_str}). Retrying {attempt + 1}/{max_retries} in {wait_time}s...")
                    time.sleep(wait_time)
                else:
                    print(f"[CLOUD_OCR] Error with model {model_name}: {e}")
                    break
        if raw_text:
            break

    if not raw_text:
        return {"error": f"Cloud OCR failed: {str(last_error or 'No text extracted.')}"}
         
    try:
        data = json.loads(raw_text)
        structured_fields = data.get("fields", [])
    except Exception as e:
        print(f"[CLOUD_OCR] Error parsing JSON: {e}")
        return {"error": "Cloud OCR failed: Invalid JSON format returned."}
        
    field_details = []
    labels_only = []
    for f in structured_fields:
        field_details.append({
            "field_number": f.get("field_number", ""),
            "field_label_si": f.get("field_label_si", ""),
            "field_label_ta": f.get("field_label_ta", ""),
            "field_label_en": f.get("field_label_en", ""),
            "field_value": f.get("field_value", ""),
            "confidence": 1.0,
            "bbox": None,
            "script": "mixed"
        })
        # For legacy `detected_fields` array (just string representations if needed)
        labels = [l for l in [f.get("field_label_en"), f.get("field_label_si"), f.get("field_label_ta")] if l]
        labels_only.append(" / ".join(labels) or f.get("field_number", "Field"))
        
    return {
        "raw_text": raw_text,
        "field_count": len(field_details),
        "detected_fields": labels_only,
        "confidence": 1.0,
        "field_details": field_details,
        "engine": "gemini"
    }
