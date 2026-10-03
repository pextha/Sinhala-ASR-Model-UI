import asyncio
import time

from fastapi import APIRouter, UploadFile, File, HTTPException, Query
from models import ScanResponse, FieldDetail
from services import ocr
from services.local_ocr_processor import LocalOCRProcessor
from services.cloud_ocr import analyze_image_with_gemini

router = APIRouter(prefix="/api/scan", tags=["scan"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg", "image/jpg", "image/png",
    "image/webp", "image/bmp", "image/tiff",
}

# ── Shared processor instance (reuses Tesseract validation) ──
_processor = None


def _get_processor() -> LocalOCRProcessor:
    """Lazy-initialise the shared LocalOCRProcessor."""
    global _processor
    if _processor is None:
        _processor = LocalOCRProcessor()
    return _processor


@router.post("/analyze", response_model=ScanResponse)
async def analyze_form(
    file: UploadFile = File(...),
    engine: str = Query(
        default="surya",
        description="OCR engine: 'surya' (Surya OCR + Hunspell), "
                    "'tesseract' (legacy Tesseract-only), or 'gemini' (Cloud OCR)."
    ),
):
    """
    Accept an image of a form and return OCR-extracted text and field count.

    Parameters
    ----------
    file : UploadFile
        The form image to scan.
    engine : str
        Which OCR engine to use:
        - ``surya`` (default): Surya OCR with Hunspell correction.
        - ``tesseract``: Legacy Tesseract-only pipeline.
        - ``gemini``: Cloud-based Gemini OCR.
    """
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported image type: {file.content_type}. "
                   f"Supported: jpeg, png, webp, bmp, tiff"
        )

    image_bytes = await file.read()
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    print(f"[SCAN] Received image: {file.filename}, size={len(image_bytes)} bytes, "
          f"type={file.content_type}, engine={engine}")
    start = time.time()

    # ── Route to the appropriate pipeline ──
    OCR_TIMEOUT_SECONDS = 300  # Surya may need more time on first load
    try:
        if engine == "gemini":
            result = await asyncio.wait_for(
                asyncio.to_thread(analyze_image_with_gemini, image_bytes),
                timeout=75, # Allow enough time for internal 3x 20s retries to finish
            )
        elif engine == "surya":
            processor = _get_processor()
            result = await asyncio.wait_for(
                asyncio.to_thread(processor.process_with_surya, image_bytes),
                timeout=OCR_TIMEOUT_SECONDS,
            )
        else:
            # Legacy Tesseract-only path
            result = await asyncio.wait_for(
                asyncio.to_thread(ocr.analyze_image, image_bytes),
                timeout=OCR_TIMEOUT_SECONDS,
            )

    except asyncio.TimeoutError:
        elapsed = time.time() - start
        print(f"[SCAN] OCR timed out after {elapsed:.1f}s")
        return ScanResponse(
            success=False,
            field_count=0,
            raw_text="",
            detected_fields=[],
            message="OCR processing timed out.",
            error=f"OCR timed out after {OCR_TIMEOUT_SECONDS}s. "
                  f"Try a smaller or clearer image.",
            engine=engine,
        )

    elapsed = time.time() - start
    print(f"[SCAN] OCR completed in {elapsed:.1f}s — engine={engine}, "
          f"fields={result.get('field_count', 0)}, "
          f"text_len={len(result.get('raw_text', ''))}")

    # ── Check for errors ──
    if "error" in result and result.get("field_count", 0) == 0:
        return ScanResponse(
            success=False,
            field_count=0,
            raw_text="",
            detected_fields=[],
            message="OCR processing failed.",
            error=result.get("error", "Unknown error."),
            engine=result.get("engine", engine),
        )

    # ── Build field_details for TrOCR/Surya responses ──
    field_details = None
    if result.get("field_details"):
        def parse_bbox(b):
            if not b: return None
            try:
                if len(b) == 4 and isinstance(b[0], (int, float)) and not isinstance(b[0], list):
                    return [int(x) for x in b]
                x_coords = [p[0] for p in b]
                y_coords = [p[1] for p in b]
                return [int(min(x_coords)), int(min(y_coords)), int(max(x_coords) - min(x_coords)), int(max(y_coords) - min(y_coords))]
            except Exception:
                return None
                
        field_details = [
            FieldDetail(
                field_number=fd.get("field_number", ""),
                field_label_si=fd.get("field_label_si", ""),
                field_label_ta=fd.get("field_label_ta", ""),
                field_label_en=fd.get("field_label_en", ""),
                field_value=fd.get("field_value", ""),
                confidence=fd.get("confidence", 0.0),
                bbox=parse_bbox(fd.get("bbox")),
                script=fd.get("script", "unknown"),
            )
            for fd in result["field_details"]
        ]

    return ScanResponse(
        success=True,
        field_count=result.get("field_count", 0),
        raw_text=result.get("raw_text", ""),
        detected_fields=result.get("detected_fields", []),
        message=f"Detected {result.get('field_count', 0)} form fields "
                f"via {result.get('engine', engine)}.",
        confidence=result.get("confidence"),
        field_details=field_details,
        engine=result.get("engine", engine),
    )
