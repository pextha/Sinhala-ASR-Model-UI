"""
Form Field Extractor — OpenCV Grid & Contour Detection
=======================================================
Detects individual form fields from a full-page form image using
morphological grid detection and contour-based fallback.  Returns
sorted, cropped field images ready for TrOCR or Tesseract OCR.

Key design decisions:
    • Two-phase detection: grid cells first, contour fallback second.
    • Script classifier routes crops to TrOCR (Sinhala) or Tesseract (English).
    • Reuses the proven preprocessing from LocalOCRProcessor.
    • Crops are sorted in reading order (top→bottom, left→right).

Usage
-----
    from services.form_field_extractor import FormFieldExtractor

    extractor = FormFieldExtractor()
    fields = extractor.extract_fields(image)

    for field in fields:
        print(field.bbox, field.script)
        # field.image is the cropped PIL Image
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

import cv2
import numpy as np
from PIL import Image

# ────────────────────────────────────────────────────────────────────
# Constants
# ────────────────────────────────────────────────────────────────────
MIN_FIELD_W = 30      # minimum crop width in pixels
MIN_FIELD_H = 15      # minimum crop height in pixels
MAX_FIELDS = 50       # cap to prevent runaway detection
CROP_PAD = 4          # extra padding around detected regions (px)
MERGE_Y_THRESH = 12   # merge vertically overlapping crops within N px

# Sinhala Unicode block
_SINHALA_RE = re.compile(r"[\u0D80-\u0DFF]")


@dataclass
class FieldCrop:
    """A single detected form field."""

    image: Image.Image          # Cropped field as PIL Image
    bbox: tuple[int, int, int, int]  # (x, y, w, h) in original image coords
    script: str = "unknown"     # "sinhala", "english", or "unknown"
    index: int = 0              # Reading order index (0-based)
    row: int = 0                # Detected row in the form
    col: int = 0                # Detected column in the form


class FormFieldExtractor:
    """Extract individual form fields from a full-page form image.

    Parameters
    ----------
    min_long_side : int
        Upscale images whose long side is smaller than this.
    grid_h_ratio : int
        Denominator for the horizontal grid kernel width.
        ``w // grid_h_ratio`` determines the minimum detectable
        horizontal line length.
    grid_v_ratio : int
        Denominator for the vertical grid kernel height.
    """

    def __init__(
        self,
        min_long_side: int = 2400,
        grid_h_ratio: int = 20,
        grid_v_ratio: int = 20,
    ) -> None:
        self.min_long_side = min_long_side
        self.grid_h_ratio = grid_h_ratio
        self.grid_v_ratio = grid_v_ratio

    # ── Public API ──────────────────────────────────────────────────

    def extract_fields(
        self,
        image_input: str | bytes | np.ndarray | Image.Image,
    ) -> list[FieldCrop]:
        """Detect and crop individual form fields.

        Parameters
        ----------
        image_input
            File path, raw bytes, NumPy BGR array, or PIL Image.

        Returns
        -------
        list[FieldCrop]
            Sorted list of cropped fields with bounding boxes and
            script classification.
        """
        bgr = self._load_bgr(image_input)
        gray = self._preprocess(bgr)

        # Phase 1: try grid-based detection
        bboxes = self._detect_grid_cells(gray)

        # Phase 2: contour fallback if grid detection yields < 2 fields
        if len(bboxes) < 2:
            print("[FieldExtractor] Grid detection found < 2 cells, "
                  "falling back to contour detection.")
            bboxes = self._detect_contour_regions(gray)

        # Deduplicate & merge overlapping bboxes
        bboxes = self._merge_overlapping(bboxes)

        # Sort in reading order
        bboxes = self._sort_reading_order(bboxes)

        # Cap
        bboxes = bboxes[:MAX_FIELDS]

        # Crop and classify
        fields: list[FieldCrop] = []
        for i, (x, y, w, h) in enumerate(bboxes):
            crop_bgr = self._safe_crop(bgr, x, y, w, h)
            if crop_bgr is None:
                continue

            pil = Image.fromarray(cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB))
            script = self._classify_script(crop_bgr)
            row, col = self._estimate_row_col(x, y, bboxes)

            fields.append(FieldCrop(
                image=pil,
                bbox=(x, y, w, h),
                script=script,
                index=i,
                row=row,
                col=col,
            ))

        print(f"[FieldExtractor] Extracted {len(fields)} fields "
              f"({sum(1 for f in fields if f.script == 'sinhala')} Sinhala, "
              f"{sum(1 for f in fields if f.script == 'english')} English)")

        return fields

    # ── Image Loading ───────────────────────────────────────────────

    @staticmethod
    def _load_bgr(
        image_input: str | bytes | np.ndarray | Image.Image,
    ) -> np.ndarray:
        """Normalise any input into a BGR numpy array."""
        import io as _io

        if isinstance(image_input, str):
            img = cv2.imread(image_input, cv2.IMREAD_COLOR)
            if img is None:
                raise ValueError(f"Could not decode image: {image_input}")
            return img

        if isinstance(image_input, bytes):
            pil = Image.open(_io.BytesIO(image_input))
            arr = np.array(pil.convert("RGB"))
            return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)

        if isinstance(image_input, Image.Image):
            arr = np.array(image_input.convert("RGB"))
            return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)

        if isinstance(image_input, np.ndarray):
            if len(image_input.shape) == 2:
                return cv2.cvtColor(image_input, cv2.COLOR_GRAY2BGR)
            return image_input

        raise TypeError(f"Unsupported image type: {type(image_input)}")

    # ── Preprocessing ───────────────────────────────────────────────

    def _preprocess(self, bgr: np.ndarray) -> np.ndarray:
        """Light preprocessing for field detection (not OCR)."""
        h, w = bgr.shape[:2]
        long_side = max(h, w)

        # Upscale small images
        if long_side < self.min_long_side:
            scale = self.min_long_side / long_side
            bgr = cv2.resize(bgr, None, fx=scale, fy=scale,
                             interpolation=cv2.INTER_CUBIC)

        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

        # Gentle blur to remove sensor noise
        gray = cv2.GaussianBlur(gray, (3, 3), 0)

        return gray

    # ── Grid Cell Detection ─────────────────────────────────────────

    def _detect_grid_cells(
        self, gray: np.ndarray
    ) -> list[tuple[int, int, int, int]]:
        """Detect rectangular grid cells using morphological line detection.

        Returns
        -------
        list[(x, y, w, h)]
            Bounding boxes of detected grid cells.
        """
        h, w = gray.shape

        # Binarise
        _, binary = cv2.threshold(
            gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
        )

        # ── Detect horizontal lines ──
        h_len = max(w // self.grid_h_ratio, 30)
        h_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (h_len, 1))
        h_lines = cv2.morphologyEx(binary, cv2.MORPH_OPEN, h_kernel)

        # ── Detect vertical lines ──
        v_len = max(h // self.grid_v_ratio, 30)
        v_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, v_len))
        v_lines = cv2.morphologyEx(binary, cv2.MORPH_OPEN, v_kernel)

        # ── Combine grid ──
        grid_mask = cv2.bitwise_or(h_lines, v_lines)

        # Dilate to connect near-misses
        dilate_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        grid_mask = cv2.dilate(grid_mask, dilate_kernel, iterations=2)

        # ── Find contours of grid cells ──
        # The cells are the white regions enclosed by the grid
        # Invert the grid mask: cells become white
        cell_mask = cv2.bitwise_not(grid_mask)

        contours, _ = cv2.findContours(
            cell_mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE
        )

        bboxes: list[tuple[int, int, int, int]] = []
        img_area = h * w

        for cnt in contours:
            x, y, cw, ch = cv2.boundingRect(cnt)
            area = cw * ch

            # Filter: too small, too large (full image), or wrong aspect ratio
            if cw < MIN_FIELD_W or ch < MIN_FIELD_H:
                continue
            if area > img_area * 0.8:  # skip the full-page contour
                continue
            if area < img_area * 0.0005:  # skip tiny specks
                continue

            bboxes.append((x, y, cw, ch))

        print(f"[FieldExtractor] Grid detection found {len(bboxes)} cells")
        return bboxes

    # ── Contour Fallback ────────────────────────────────────────────

    def _detect_contour_regions(
        self, gray: np.ndarray
    ) -> list[tuple[int, int, int, int]]:
        """Fallback: detect text blocks using dilation + contours.

        This works for forms without visible grid lines by grouping
        nearby text pixels into rectangular regions.
        """
        h, w = gray.shape

        # Binarise
        _, binary = cv2.threshold(
            gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
        )

        # Dilate horizontally to merge characters into lines/blocks
        rect_kernel = cv2.getStructuringElement(
            cv2.MORPH_RECT, (max(w // 15, 25), 5)
        )
        dilated = cv2.dilate(binary, rect_kernel, iterations=1)

        contours, _ = cv2.findContours(
            dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )

        bboxes: list[tuple[int, int, int, int]] = []
        img_area = h * w

        for cnt in contours:
            x, y, cw, ch = cv2.boundingRect(cnt)
            area = cw * ch

            if cw < MIN_FIELD_W or ch < MIN_FIELD_H:
                continue
            if area > img_area * 0.8:
                continue

            bboxes.append((x, y, cw, ch))

        print(f"[FieldExtractor] Contour detection found {len(bboxes)} regions")
        return bboxes

    # ── Bbox Utilities ──────────────────────────────────────────────

    @staticmethod
    def _merge_overlapping(
        bboxes: list[tuple[int, int, int, int]],
    ) -> list[tuple[int, int, int, int]]:
        """Merge bounding boxes that overlap significantly."""
        if len(bboxes) <= 1:
            return bboxes

        # Sort by y then x
        bboxes = sorted(bboxes, key=lambda b: (b[1], b[0]))
        merged: list[tuple[int, int, int, int]] = [bboxes[0]]

        for x, y, w, h in bboxes[1:]:
            mx, my, mw, mh = merged[-1]

            # Check vertical overlap
            if (y < my + mh + MERGE_Y_THRESH and
                    abs(x - mx) < min(w, mw) * 0.3):
                # Merge: expand the previous box
                nx = min(mx, x)
                ny = min(my, y)
                nw = max(mx + mw, x + w) - nx
                nh = max(my + mh, y + h) - ny
                merged[-1] = (nx, ny, nw, nh)
            else:
                merged.append((x, y, w, h))

        return merged

    @staticmethod
    def _sort_reading_order(
        bboxes: list[tuple[int, int, int, int]],
    ) -> list[tuple[int, int, int, int]]:
        """Sort bounding boxes in reading order: top-to-bottom, left-to-right.

        Groups boxes into rows (within a Y-tolerance), then sorts
        each row left-to-right.
        """
        if not bboxes:
            return bboxes

        # Sort by Y first
        bboxes = sorted(bboxes, key=lambda b: b[1])

        # Group into rows
        rows: list[list[tuple[int, int, int, int]]] = []
        current_row: list[tuple[int, int, int, int]] = [bboxes[0]]
        current_y = bboxes[0][1]

        for box in bboxes[1:]:
            if abs(box[1] - current_y) < MERGE_Y_THRESH:
                current_row.append(box)
            else:
                rows.append(current_row)
                current_row = [box]
                current_y = box[1]
        rows.append(current_row)

        # Sort each row left-to-right
        result: list[tuple[int, int, int, int]] = []
        for row in rows:
            row.sort(key=lambda b: b[0])
            result.extend(row)

        return result

    @staticmethod
    def _safe_crop(
        bgr: np.ndarray, x: int, y: int, w: int, h: int,
    ) -> Optional[np.ndarray]:
        """Crop with bounds checking and padding."""
        img_h, img_w = bgr.shape[:2]

        # Apply padding
        x1 = max(0, x - CROP_PAD)
        y1 = max(0, y - CROP_PAD)
        x2 = min(img_w, x + w + CROP_PAD)
        y2 = min(img_h, y + h + CROP_PAD)

        crop = bgr[y1:y2, x1:x2]
        if crop.size == 0:
            return None

        return crop

    @staticmethod
    def _classify_script(crop_bgr: np.ndarray) -> str:
        """Classify whether a crop contains primarily Sinhala or English text.

        Uses a pixel-density heuristic: Sinhala script has more complex
        glyphs with higher ink density compared to Latin characters.
        Additionally checks the vertical profile — Sinhala characters
        tend to use more of the vertical space due to vowel signs.

        This is a fast, offline heuristic that avoids needing Tesseract
        for script detection.
        """
        gray = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2GRAY)
        _, binary = cv2.threshold(
            gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
        )

        h, w = binary.shape
        total = h * w
        if total == 0:
            return "unknown"

        # Ink density ratio (foreground pixels / total)
        ink_pixels = cv2.countNonZero(binary)
        ink_ratio = ink_pixels / total

        # Vertical profile analysis — count the fraction of rows
        # that have significant ink
        row_ink = np.sum(binary > 0, axis=1)
        active_rows = np.sum(row_ink > w * 0.05)
        vertical_fill = active_rows / h if h > 0 else 0

        # Sinhala heuristics:
        #   - Higher ink density (complex glyphs): > 0.12
        #   - Higher vertical fill (vowel signs above/below): > 0.6
        # English/Latin:
        #   - Lower ink density: typically 0.05-0.12
        #   - Lower vertical fill: typically 0.3-0.5

        if ink_ratio > 0.10 and vertical_fill > 0.55:
            return "sinhala"
        elif ink_ratio < 0.08 and vertical_fill < 0.45:
            return "english"
        else:
            # Ambiguous — default to sinhala (the high-accuracy model)
            return "sinhala"

    @staticmethod
    def _estimate_row_col(
        x: int, y: int,
        all_bboxes: list[tuple[int, int, int, int]],
    ) -> tuple[int, int]:
        """Estimate the row and column of a bbox within the form grid."""
        if not all_bboxes:
            return (0, 0)

        # Unique Y positions (within tolerance) → rows
        y_positions = sorted(set(b[1] for b in all_bboxes))
        row = 0
        for i, yp in enumerate(y_positions):
            if abs(y - yp) < MERGE_Y_THRESH:
                row = i
                break

        # Among same-row boxes, find column index
        row_boxes = sorted(
            [b for b in all_bboxes if abs(b[1] - y) < MERGE_Y_THRESH],
            key=lambda b: b[0],
        )
        col = 0
        for i, b in enumerate(row_boxes):
            if b[0] == x:
                col = i
                break

        return (row, col)
