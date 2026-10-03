import os
from services.local_ocr_processor import LocalOCRProcessor

_processor = None

def analyze_image(image_bytes: bytes) -> dict:
    global _processor
    if _processor is None:
        _processor = LocalOCRProcessor()
    return _processor.process(image_bytes)
