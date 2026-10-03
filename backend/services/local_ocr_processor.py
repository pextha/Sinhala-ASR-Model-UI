"""
LocalOCRProcessor — Offline-First Bilingual OCR Pipeline
=========================================================
Preprocesses physical form images and extracts mixed Sinhala + English text
using OpenCV, PyTesseract, and TrOCR.
"""

from __future__ import annotations

import io
import os
import re
import sqlite3
from datetime import datetime
from typing import Optional

import cv2
import numpy as np
import pytesseract
from PIL import Image

_DEFAULT_TESSERACT_CMD = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
if os.path.isfile(_DEFAULT_TESSERACT_CMD):
    pytesseract.pytesseract.tesseract_cmd = _DEFAULT_TESSERACT_CMD

_SINHALA_RE = re.compile(r"[\u0D80-\u0DFF]")
_DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "sinhala_asr.db")

class LocalOCRProcessor:
    def __init__(
        self,
        tesseract_cmd: Optional[str] = None,
        lang: str = "sin+eng",
        psm: int = 6,
        oem: int = 3,
        db_path: Optional[str] = None,
        min_long_side: int = 2400,
    ) -> None:
        if tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

        self.lang = lang
        self.psm = psm
        self.oem = oem
        self.db_path = db_path or _DB_PATH
        self.min_long_side = min_long_side

        self._validate_tesseract()

    def _validate_tesseract(self) -> None:
        try:
            version = pytesseract.get_tesseract_version()
            print(f"[LocalOCRProcessor] Tesseract {version} detected.")
        except pytesseract.TesseractNotFoundError:
            raise EnvironmentError(
                "Tesseract is not installed or not on PATH.\n"
                "Install from: https://github.com/tesseract-ocr/tesseract"
            )

    def _preprocess(self, bgr: np.ndarray) -> np.ndarray:
        h, w = bgr.shape[:2]
        long_side = max(h, w)
        if long_side < self.min_long_side:
            scale = self.min_long_side / long_side
            bgr = cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        gray = cv2.GaussianBlur(gray, (3, 3), 0)
        return gray

    def _clean_text(self, text: str) -> str:
        text = re.sub(r"[^\w\s\u0D80-\u0DFF.,;:'\"()\-/?!]", "", text)
        text = re.sub(r"\s+", " ", text).strip()
        return text

    def _run_tesseract(self, img: np.ndarray) -> str:
        custom_config = f"--oem {self.oem} --psm {self.psm}"
        try:
            text = pytesseract.image_to_string(img, lang=self.lang, config=custom_config)
            return text
        except Exception as e:
            print(f"[LocalOCRProcessor] Tesseract failed: {e}")
            return ""

    def process(self, image_input: str | bytes | np.ndarray) -> dict:
        """Legacy full-page Tesseract process"""
        try:
            from services.form_field_extractor import FormFieldExtractor
            extractor = FormFieldExtractor()
            bgr = extractor._load_bgr(image_input)
            gray = self._preprocess(bgr)
            raw_text = self._run_tesseract(gray)
            cleaned_text = self._clean_text(raw_text)
            
            return {
                "raw_text": cleaned_text,
                "detected_fields": [],
                "field_count": 0,
                "timestamp": datetime.now().isoformat(),
                "source": "scan",
                "status": "pending",
                "engine": "tesseract"
            }
        except Exception as exc:
            return {
                "raw_text": "",
                "detected_fields": [],
                "field_count": 0,
                "timestamp": datetime.now().isoformat(),
                "source": "scan",
                "status": "error",
                "error": str(exc),
                "engine": "tesseract"
            }

    def process_with_trocr(self, image_input: str | bytes | np.ndarray) -> dict:
        try:
            from services.form_field_extractor import FormFieldExtractor
            from services.trocr_engine import SinhalaTrOCR
            
            extractor = FormFieldExtractor(min_long_side=self.min_long_side)
            fields = extractor.extract_fields(image_input)
            
            if not fields:
                print("[LocalOCRProcessor] No fields extracted — falling back to Tesseract.")
                return self.process(image_input)
                
            sinhala_fields = [f for f in fields if f.script == "sinhala"]
            english_fields = [f for f in fields if f.script != "sinhala"]
            
            field_results = [None] * len(fields)
            
            if sinhala_fields:
                import os
                debug_dir = os.path.join(os.getcwd(), "debug_crops")
                os.makedirs(debug_dir, exist_ok=True)
                
                trocr = SinhalaTrOCR()
                sinhala_images = []
                for idx, f in enumerate(sinhala_fields):
                    debug_path = os.path.join(debug_dir, f"crop_{f.index}_sinhala.jpg")
                    f.image.save(debug_path)
                    sinhala_images.append(f.image)
                    
                trocr_results = trocr.recognize_batch(sinhala_images)
                
                for f, (text, conf) in zip(sinhala_fields, trocr_results):
                    field_results[f.index] = {
                        "text": text,
                        "confidence": round(conf, 3),
                        "bbox": list(f.bbox),
                        "script": "sinhala",
                    }
                    
            for f in english_fields:
                import os
                debug_dir = os.path.join(os.getcwd(), "debug_crops")
                os.makedirs(debug_dir, exist_ok=True)
                
                debug_path = os.path.join(debug_dir, f"crop_{f.index}_english.jpg")
                f.image.save(debug_path)
                
                img_arr = np.array(f.image.convert("RGB"))
                bgr = cv2.cvtColor(img_arr, cv2.COLOR_RGB2BGR)
                gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
                preprocessed = self._preprocess(cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR))
                
                text = self._run_tesseract(preprocessed)
                cleaned = self._clean_text(text).strip()
                
                field_results[f.index] = {
                    "text": cleaned,
                    "confidence": 0.7,
                    "bbox": list(f.bbox),
                    "script": "english",
                }
                
            raw_text = "\n".join([r["text"] for r in field_results if r])
            confs = [r["confidence"] for r in field_results if r and "confidence" in r]
            avg_conf = sum(confs) / len(confs) if confs else 0.0
            
            return {
                "raw_text": raw_text,
                "detected_fields": [],
                "field_count": len(fields),
                "field_details": [r for r in field_results if r],
                "confidence": avg_conf,
                "engine": "trocr",
                "timestamp": datetime.now().isoformat(),
                "source": "scan",
                "status": "pending",
            }
            
        except Exception as exc:
            return {
                "raw_text": "",
                "detected_fields": [],
                "field_count": 0,
                "timestamp": datetime.now().isoformat(),
                "source": "scan",
                "status": "error",
                "error": str(exc),
                "engine": "trocr"
            }

    def process_with_surya(self, image_input: bytes) -> dict:
        import urllib.request
        import urllib.error
        import json
        import subprocess
        import time
        from datetime import datetime
        
        worker_url = "http://127.0.0.1:8001/ocr"
        
        def send_request():
            req = urllib.request.Request(worker_url, data=image_input, headers={'Content-Type': 'application/octet-stream'}, method='POST')
            try:
                with urllib.request.urlopen(req, timeout=300) as response:
                    return json.loads(response.read().decode('utf-8'))
            except urllib.error.URLError as e:
                return None
                
        out = send_request()
        
        if out is None:
            # Worker is not running, spawn it
            print("[LocalOCRProcessor] Surya worker not running. Spawning persistent background worker...")
            script_path = os.path.join(os.path.dirname(__file__), "surya_worker.py")
            base_dir = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
            python_exe = os.path.join(base_dir, ".venv-surya", "Scripts", "python.exe")
            if not os.path.exists(python_exe):
                python_exe = os.path.join(base_dir, ".venv", "Scripts", "python.exe")
            
            # Use DETACHED_PROCESS flag on Windows to keep it running independently
            CREATE_NO_WINDOW = 0x08000000
            DETACHED_PROCESS = 0x00000008
            subprocess.Popen(
                [python_exe, script_path], 
                creationflags=DETACHED_PROCESS | CREATE_NO_WINDOW,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL
            )
            
            # Poll until worker is ready
            max_retries = 30
            for i in range(max_retries):
                time.sleep(2)
                print(f"[LocalOCRProcessor] Waiting for Surya worker to load models ({i+1}/{max_retries})...")
                try:
                    req = urllib.request.Request("http://127.0.0.1:8001/health")
                    with urllib.request.urlopen(req, timeout=5) as resp:
                        if resp.status == 200:
                            break
                except Exception:
                    pass
            else:
                return {
                    "raw_text": "",
                    "detected_fields": [],
                    "field_count": 0,
                    "timestamp": datetime.now().isoformat(),
                    "source": "scan",
                    "status": "error",
                    "error": "Failed to start or connect to Surya worker after 60 seconds.",
                    "engine": "surya"
                }
                
            # Retry the OCR request
            out = send_request()
            if out is None:
                return {
                    "raw_text": "",
                    "detected_fields": [],
                    "field_count": 0,
                    "timestamp": datetime.now().isoformat(),
                    "source": "scan",
                    "status": "error",
                    "error": "Surya worker started but OCR request failed.",
                    "engine": "surya"
                }
                
        if "error" in out:
            return {
                "raw_text": "",
                "detected_fields": [],
                "field_count": 0,
                "timestamp": datetime.now().isoformat(),
                "source": "scan",
                "status": "error",
                "error": out["error"],
                "engine": "surya"
            }
            
        fields = out.get("fields", [])
        
        # Robust heuristic using field numbering + Y-coordinates
        number_pattern = re.compile(r"^(\d+[\.\)]|\([A-Za-z]\)|[A-Za-z]\.)")
        
        valid_fields = []
        for f in fields:
            text = f["text"].strip()
            if not text:
                continue
            if f.get("bbox"):
                f["min_y"] = min(p[1] for p in f["bbox"])
                f["max_y"] = max(p[1] for p in f["bbox"])
                f["center_y"] = sum(p[1] for p in f["bbox"]) / 4.0
                f["min_x"] = min(p[0] for p in f["bbox"])
            else:
                f["min_y"] = f["max_y"] = f["center_y"] = f["min_x"] = 0
            valid_fields.append(f)
            
        # Sort fields top-to-bottom
        valid_fields.sort(key=lambda x: (x["min_y"], x["min_x"]))
        
        # Identify field anchors (lines starting with a number)
        anchors = []
        for f in valid_fields:
            match = number_pattern.match(f["text"])
            if match:
                anchors.append({
                    "number": match.group(1),
                    "min_y": f["min_y"],
                    "center_y": f["center_y"],
                    "field_data": f,
                    "match": match
                })
        # Validate sequence to remove implausible jumps (e.g. OCR hallucinations)
        plausible_anchors = []
        last_valid_num = None
        
        for a in anchors:
            # Parse number into list of ints, e.g. "4.3" -> [4, 3]
            curr_num = [int(x) for x in a["number"].split('.') if x.isdigit()]
            if not curr_num:
                continue
                
            if not last_valid_num:
                plausible_anchors.append(a)
                last_valid_num = curr_num
                continue
                
            major_diff = curr_num[0] - last_valid_num[0]
            is_plausible = True
            
            # Reject large forward jumps (e.g. 4 -> 11)
            if major_diff > 4:
                is_plausible = False
            # Reject backward jumps, unless it seems like a new section starting at 1
            elif major_diff < 0 and curr_num[0] != 1:
                is_plausible = False
            # If major number is the same, check minor number sequence
            elif major_diff == 0:
                if len(curr_num) > 1 and len(last_valid_num) > 1:
                    minor_diff = curr_num[1] - last_valid_num[1]
                    # Minor sequence shouldn't jump wildly or go backward
                    if minor_diff > 4 or minor_diff < 0:
                        is_plausible = False
                        
            if is_plausible:
                plausible_anchors.append(a)
                last_valid_num = curr_num
                
        anchors = plausible_anchors
        
        grouped_fields = []
        
        # Determine detection mode:
        # If number anchors cover less than 25% of detected lines, the form is likely
        # a table-based layout (no numbered fields). Use table-row mode instead.
        anchor_coverage = len(anchors) / len(valid_fields) if valid_fields else 0
        use_table_mode = (len(anchors) == 0) or (anchor_coverage < 0.25 and len(anchors) < 3)
        
        if use_table_mode:
            # TABLE MODE: each text line is its own field (label = the text, value = empty)
            # Typical for grid/table forms where rows have labels but no field numbers.
            # Use X-coordinate to distinguish label lines (left-aligned) from noise.
            image_x_positions = [f["min_x"] for f in valid_fields if f.get("min_x", 0) > 0]
            page_left_boundary = min(image_x_positions) if image_x_positions else 0
            page_right_boundary = max(f.get("min_x", 0) + 10 for f in valid_fields) if valid_fields else 600
            left_col_threshold = page_left_boundary + (page_right_boundary - page_left_boundary) * 0.55
            
            for f in valid_fields:
                text = f["text"].strip()
                if not text:
                    continue
                # Discard pure punctuation/garbage
                valid_chars = re.sub(r'[^\w\u0D80-\u0DFF\u0B80-\u0BFF]', '', text)
                if len(valid_chars) < 2:
                    continue
                    
                has_en = bool(re.search(r'[a-zA-Z]', text))
                has_si = bool(re.search(r'[\u0D80-\u0DFF]', text))
                has_ta = bool(re.search(r'[\u0B80-\u0BFF]', text))
                
                field = {
                    "field_number": "",
                    "field_label_si": text if has_si else "",
                    "field_label_ta": text if (has_ta and not has_si) else "",
                    "field_label_en": text if (has_en and not has_si and not has_ta) else "",
                    "field_value": "",
                    "confidence": f["confidence"],
                    "bbox": f.get("bbox"),
                    "script": f.get("script", "unknown")
                }
                grouped_fields.append(field)
        elif not anchors:
            pass  # No fields at all — grouped_fields stays empty
        else:
            # Group lines strictly between the Y-coordinates of consecutive anchors
            # Calculate average line height to determine a proportional margin
            line_heights = [f["max_y"] - f["min_y"] for f in valid_fields if f["max_y"] > f["min_y"]]
            avg_line_height = sum(line_heights) / len(line_heights) if line_heights else 30.0
            margin_y = avg_line_height * 0.7  # 70% of average line height as tolerance
            
            for j in range(len(anchors)):
                start_y = anchors[j]["center_y"] - margin_y
                if j == 0:
                    start_y = -float('inf')
                    
                end_y = anchors[j+1]["center_y"] - margin_y if j + 1 < len(anchors) else float('inf')
                
                current_field = {
                    "field_number": anchors[j]["number"],
                    "field_label_si": "",
                    "field_label_ta": "",
                    "field_label_en": "",
                    "field_value": "",
                    "confidence": anchors[j]["field_data"]["confidence"],
                    "bbox": anchors[j]["field_data"].get("bbox"),
                    "script": anchors[j]["field_data"].get("script", "unknown")
                }
                
                field_confidences = [anchors[j]["field_data"]["confidence"]]
                
                # Process the anchor text itself
                anchor_text = anchors[j]["field_data"]["text"].strip()
                match = anchors[j]["match"]
                rem = anchor_text[match.end():].strip()
                if rem:
                    if re.search(r'[a-zA-Z]', rem): current_field["field_label_en"] = rem
                    elif re.search(r'[\u0D80-\u0DFF]', rem): current_field["field_label_si"] = rem
                    else: current_field["field_label_ta"] = rem
                
                # Add all other lines in this vertical boundary
                for f in valid_fields:
                    if f == anchors[j]["field_data"]:
                        continue
                        
                    if start_y <= f["center_y"] < end_y:
                        text = f["text"].strip()
                        
                        # --- Garbage Detection ---
                        # 1. Must have at least 2 meaningful alphanumeric/Sinhala/Tamil chars
                        valid_chars = re.sub(r'[^\w\u0D80-\u0DFF\u0B80-\u0BFF]', '', text)
                        if len(valid_chars) < 2:
                            continue
                        # 2. High punctuation density: e.g. ": : 11:01 : 11 : 01"
                        punc_count = len(re.findall(r'[:\.\…\s\-/]', text))
                        if len(text) > 0 and punc_count / len(text) > 0.55:
                            continue
                        # 3. Repeated colon patterns (e.g. ": :" or "::")
                        if re.search(r'(:[\s:]+){2,}', text):
                            continue
                            
                        has_en = bool(re.search(r'[a-zA-Z]', text))
                        has_si = bool(re.search(r'[\u0D80-\u0DFF]', text))
                        has_ta = bool(re.search(r'[\u0B80-\u0BFF]', text))
                        
                        field_confidences.append(f["confidence"])
                        
                        # --- Label Context Detection ---
                        # A line is label context if it:
                        # 1. Starts with a sub-bullet (i., ii., a), (b), etc.)
                        # 2. Ends with a colon/question mark (typical label terminators)
                        # 3. Is a long Sinhala/Tamil phrase (> 10 native script chars) - pre-printed labels are verbose
                        # 4. Is mixed-script (Sinhala + English / Tamil + English - typical for trilingual form labels)
                        si_chars = len(re.findall(r'[\u0D80-\u0DFF]', text))
                        ta_chars = len(re.findall(r'[\u0B80-\u0BFF]', text))
                        is_label_context = False
                        if re.match(r'^(\(?[a-zA-ZivxlcdmVXILCDM]+\)?[\.)])\s*', text):
                            is_label_context = True
                        elif re.search(r'[：:？?]\s*[\.…]*$', text):
                            is_label_context = True
                        elif si_chars > 8 or ta_chars > 8:
                            # Long native-script phrase = almost certainly a pre-printed label
                            is_label_context = True
                        elif (has_si or has_ta) and has_en:
                            # Mixed-script = trilingual label continuation
                            is_label_context = True
                            
                        if is_label_context:
                            # Always route label-like text to the read-only label area,
                            # regardless of whether the slot is already filled (append)
                            if has_si:
                                current_field["field_label_si"] = (current_field["field_label_si"] + " " + text).strip()
                            elif has_ta:
                                current_field["field_label_ta"] = (current_field["field_label_ta"] + " " + text).strip()
                            elif has_en:
                                current_field["field_label_en"] = (current_field["field_label_en"] + " " + text).strip()
                            else:
                                current_field["field_label_en"] = (current_field["field_label_en"] + " " + text).strip()
                        else:
                            # Short, non-descriptive text that doesn't look like a label
                            # Only goes to field_value if none of the label slots can take it
                            if has_si and not current_field["field_label_si"]:
                                current_field["field_label_si"] = text
                            elif has_en and not current_field["field_label_en"]:
                                current_field["field_label_en"] = text
                            elif has_ta and not current_field["field_label_ta"]:
                                current_field["field_label_ta"] = text
                            else:
                                # Genuinely looks like a user-filled answer
                                if current_field["field_value"]:
                                    current_field["field_value"] += " " + text
                                else:
                                    current_field["field_value"] = text
                                
                if field_confidences:
                    current_field["confidence"] = sum(field_confidences) / len(field_confidences)
                    
                grouped_fields.append(current_field)
            
        labels_only = []
        for f in grouped_fields:
            labels = [l for l in [f.get("field_label_en"), f.get("field_label_si"), f.get("field_label_ta")] if l]
            labels_only.append(" / ".join(labels) or f.get("field_number", "Field"))
            
        raw_text = "\n".join([f["text"] for f in fields])
        confs = [f["confidence"] for f in fields]
        avg_conf = sum(confs) / len(confs) if confs else 0.0
        
        return {
            "raw_text": raw_text,
            "detected_fields": labels_only,
            "field_count": len(grouped_fields),
            "field_details": grouped_fields,
            "confidence": avg_conf,
            "engine": "surya",
            "timestamp": datetime.now().isoformat(),
            "source": "scan",
            "status": "pending",
        }

    def save_to_sqlite(self, result: dict, record_id: Optional[int] = None) -> int:
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()
        try:
            if record_id is None:
                cur.execute('''INSERT INTO records 
                    (transcription, translation, language, status, created_at, updated_at, source, scan_text) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)''',
                    ("", "", "sin", result["status"], result["timestamp"], result["timestamp"], result["source"], result.get("raw_text", ""))
                )
                record_id = cur.lastrowid
            else:
                cur.execute('''UPDATE records SET scan_text = ?, updated_at = ?, status = ? WHERE id = ?''',
                    (result.get("raw_text", ""), datetime.now().isoformat(), result["status"], record_id)
                )
            conn.commit()
            return record_id
        finally:
            conn.close()
