import os
import sys
import time
import json
import random
from pathlib import Path
import PIL.Image
import io
import jiwer
from dotenv import load_dotenv
from google import genai
from pydantic import BaseModel

sys.stdout.reconfigure(encoding='utf-8')
load_dotenv('backend/.env')

api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    print("Error: GEMINI_API_KEY is not set.")
    sys.exit(1)

client = genai.Client(api_key=api_key)

class StructuredField(BaseModel):
    field_number: str
    field_label_si: str
    field_label_ta: str
    field_label_en: str
    field_value: str

class FormResponse(BaseModel):
    fields: list[StructuredField]

PROMPT = (
    "Extract all the text from this image and group it into logical form fields. "
    "Forms often have trilingual labels (Sinhala, Tamil, English) for the same field. "
    "Group all labels that belong to the SAME logical field into a single object. "
    "If a language is missing, use an empty string. "
    "If the user has written a value/answer for the field, extract it into field_value, otherwise use an empty string. "
    "If there is a field number (e.g. '1.', '2', '(A)'), put it in field_number, otherwise empty string."
)

def call_gemini(model_name: str, img: PIL.Image.Image, use_schema=True):
    max_retries = 3
    for attempt in range(max_retries):
        try:
            t0 = time.perf_counter()
            config = {
                'http_options': {'timeout': 90000},
            }
            if use_schema:
                config['response_mime_type'] = 'application/json'
                config['response_schema'] = FormResponse
                
            response = client.models.generate_content(
                model=model_name,
                contents=[PROMPT if use_schema else "Extract all text exactly as written in the image. Return only text.", img],
                config=config
            )
            lat = time.perf_counter() - t0
            return response.text.strip(), lat, None
        except Exception as e:
            err = str(e)
            if ("429" in err or "503" in err) and attempt < max_retries - 1:
                wait_t = 6 * (attempt + 1)
                print(f"[{model_name}] Busy/RateLimit ({err[:60]}...). Retrying in {wait_t}s...")
                time.sleep(wait_t)
            else:
                return None, 0, err
    return None, 0, "Max retries exceeded"

def run_evaluation():
    print("=" * 70)
    print("EVALUATING GEMINI-3.5-FLASH vs GEMINI-3.5-FLASH-LITE")
    print("=" * 70)

    # 1. Evaluate on 10 Form Field Crops with exact Ground Truth (.gt.txt)
    crops_dir = Path("real/forms/crops")
    gt_files = sorted(list(crops_dir.glob("*.gt.txt")))
    
    # Pick a deterministic, representative sample of 10 crops
    random.seed(42)
    sample_gts = random.sample(gt_files, min(10, len(gt_files)))
    
    crop_results = []
    print(f"\n--- Part 1: Field-Level OCR & CER Comparison ({len(sample_gts)} samples) ---")
    
    for i, gt_file in enumerate(sample_gts, 1):
        img_file = gt_file.parent / (gt_file.name[:-7] + ".png")
        if not img_file.exists():
            continue
            
        gt_text = gt_file.read_text(encoding="utf-8").strip()
        img = PIL.Image.open(img_file)
        
        # Test Flash
        flash_text, flash_lat, flash_err = call_gemini('gemini-3.5-flash', img, use_schema=False)
        time.sleep(2)
        
        # Test Flash-Lite
        lite_text, lite_lat, lite_err = call_gemini('gemini-3.5-flash-lite', img, use_schema=False)
        time.sleep(2)
        
        # Calculate CER without spaces
        gt_clean = gt_text.replace(" ", "")
        
        flash_clean = (flash_text or "").replace(" ", "").replace("\n", "")
        lite_clean = (lite_text or "").replace(" ", "").replace("\n", "")
        
        cer_flash = jiwer.cer(gt_clean, flash_clean) if gt_clean and flash_text else 1.0
        cer_lite = jiwer.cer(gt_clean, lite_clean) if gt_clean and lite_text else 1.0
        
        crop_results.append({
            "image": img_file.name,
            "gt": gt_text,
            "flash": {"text": flash_text, "cer": cer_flash, "lat": flash_lat, "err": flash_err},
            "lite": {"text": lite_text, "cer": cer_lite, "lat": lite_lat, "err": lite_err}
        })
        
        print(f"[{i}/{len(sample_gts)}] {img_file.name}")
        print(f"  GT:         {gt_text[:60]}")
        print(f"  Flash:      CER={cer_flash:.4f} ({flash_lat:.2f}s) -> {(flash_text or '')[:60]}")
        print(f"  Flash-Lite: CER={cer_lite:.4f} ({lite_lat:.2f}s) -> {(lite_text or '')[:60]}")

    # 2. Evaluate on Full Complex Government Forms for Structured Field Extraction
    forms_dir = Path("real/forms")
    full_form_files = sorted([f for f in forms_dir.glob("Screenshot*.png") if "crop" not in f.name])[:5]
    
    print(f"\n--- Part 2: Structured Trilingual Field Extraction ({len(full_form_files)} full forms) ---", flush=True)
    form_results = []
    
    for j, form_img_path in enumerate(full_form_files, 1):
        img = PIL.Image.open(form_img_path)
        print(f"\nProcessing Form [{j}/{len(full_form_files)}]: {form_img_path.name}...")
        
        # Flash
        flash_json_raw, flash_lat, flash_err = call_gemini('gemini-3.5-flash', img, use_schema=True)
        time.sleep(2.5)
        
        # Flash-Lite
        lite_json_raw, lite_lat, lite_err = call_gemini('gemini-3.5-flash-lite', img, use_schema=True)
        time.sleep(2.5)
        
        # Parse fields
        flash_fields = []
        if flash_json_raw:
            try:
                flash_fields = json.loads(flash_json_raw).get("fields", [])
            except Exception as e:
                flash_err = f"JSON parse error: {e}"
                
        lite_fields = []
        if lite_json_raw:
            try:
                lite_fields = json.loads(lite_json_raw).get("fields", [])
            except Exception as e:
                lite_err = f"JSON parse error: {e}"
                
        form_results.append({
            "image": form_img_path.name,
            "flash": {"field_count": len(flash_fields), "lat": flash_lat, "err": flash_err, "fields": flash_fields},
            "lite": {"field_count": len(lite_fields), "lat": lite_lat, "err": lite_err, "fields": lite_fields}
        })
        
        print(f"  Flash:      {len(flash_fields)} fields extracted in {flash_lat:.2f}s (Error: {flash_err})")
        print(f"  Flash-Lite: {len(lite_fields)} fields extracted in {lite_lat:.2f}s (Error: {lite_err})")
        
        # Print sample comparison of first 2 fields
        if flash_fields and lite_fields:
            print(f"  Sample Field 1:")
            f1 = flash_fields[0]
            l1 = lite_fields[0]
            print(f"    Flash:      [{f1.get('field_number')}] SI: {f1.get('field_label_si')} | EN: {f1.get('field_label_en')}")
            print(f"    Flash-Lite: [{l1.get('field_number')}] SI: {l1.get('field_label_si')} | EN: {l1.get('field_label_en')}")

    # Summary Statistics
    avg_cer_flash = sum(c["flash"]["cer"] for c in crop_results) / len(crop_results) if crop_results else 0
    avg_cer_lite = sum(c["lite"]["cer"] for c in crop_results) / len(crop_results) if crop_results else 0
    
    avg_lat_crop_flash = sum(c["flash"]["lat"] for c in crop_results) / len(crop_results) if crop_results else 0
    avg_lat_crop_lite = sum(c["lite"]["lat"] for c in crop_results) / len(crop_results) if crop_results else 0
    
    avg_fields_flash = sum(f["flash"]["field_count"] for f in form_results) / len(form_results) if form_results else 0
    avg_fields_lite = sum(f["lite"]["field_count"] for f in form_results) / len(form_results) if form_results else 0
    
    avg_lat_form_flash = sum(f["flash"]["lat"] for f in form_results) / len(form_results) if form_results else 0
    avg_lat_form_lite = sum(f["lite"]["lat"] for f in form_results) / len(form_results) if form_results else 0

    summary = {
        "crop_evaluation": {
            "sample_count": len(crop_results),
            "flash_avg_cer": round(avg_cer_flash, 4),
            "lite_avg_cer": round(avg_cer_lite, 4),
            "flash_avg_latency": round(avg_lat_crop_flash, 2),
            "lite_avg_latency": round(avg_lat_crop_lite, 2),
        },
        "form_evaluation": {
            "form_count": len(form_results),
            "flash_avg_field_count": round(avg_fields_flash, 1),
            "lite_avg_field_count": round(avg_fields_lite, 1),
            "flash_avg_latency": round(avg_lat_form_flash, 2),
            "lite_avg_latency": round(avg_lat_form_lite, 2),
        },
        "crop_details": crop_results,
        "form_details": form_results
    }
    
    out_path = Path("gemini_comparison_results.json")
    out_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n" + "=" * 70)
    print("FINAL SUMMARY COMPARISON:")
    print("=" * 70)
    print(f"CROP OCR (CER) - Lower is better:")
    print(f"  Flash Avg CER:      {avg_cer_flash:.4f} (Avg Latency: {avg_lat_crop_flash:.2f}s)")
    print(f"  Flash-Lite Avg CER: {avg_cer_lite:.4f} (Avg Latency: {avg_lat_crop_lite:.2f}s)")
    diff_cer = avg_cer_lite - avg_cer_flash
    print(f"  CER Difference:     {diff_cer:+.4f} ({'Regression' if diff_cer > 0 else 'Improvement'})")
    print(f"\nSTRUCTURED FORM EXTRACTION:")
    print(f"  Flash Avg Fields:      {avg_fields_flash:.1f} (Avg Latency: {avg_lat_form_flash:.2f}s)")
    print(f"  Flash-Lite Avg Fields: {avg_fields_lite:.1f} (Avg Latency: {avg_lat_form_lite:.2f}s)")
    print(f"Detailed results saved to {out_path}")

if __name__ == "__main__":
    run_evaluation()
