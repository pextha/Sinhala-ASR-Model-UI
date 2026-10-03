"""
test_asr_integration.py - ASR Integration Verification Script
=============================================================
Run this script from the backend directory to verify that:

  1. ASR_MODEL_PATH resolves correctly.
  2. Required model weight files are present.
  3. A dummy silent-audio inference completes without errors.

Usage:
    cd d:\\Research\\Sinhala-ASR-Model-UI\\backend
    python test_asr_integration.py

Or with a custom model path:
    ASR_MODEL_PATH=D:\\Research\\results\\sinhala-asr-final-model-v2 python test_asr_integration.py

Exit codes:
    0  All checks passed.
    1  One or more checks failed.
"""

from __future__ import annotations

import asyncio
import io
import struct
import sys
import wave
from pathlib import Path

# Reconfigure stdout for UTF-8 so Sinhala characters print correctly on Windows
sys.stdout.reconfigure(encoding="utf-8")


# ── Helpers ───────────────────────────────────────────────────────────────────

PASS  = "  [PASS]"
FAIL  = "  [FAIL]"
INFO  = "  [INFO]"
WARN  = "  [WARN]"
SEP   = "-" * 60

failures: list[str] = []


def check(label: str, condition: bool, detail: str = "") -> None:
    status = PASS if condition else FAIL
    print(f"{status}  {label}")
    if detail:
        print(f"        {detail}")
    if not condition:
        failures.append(label)


def info(msg: str) -> None:
    print(f"{INFO}  {msg}")


def _make_silent_wav(duration_s: float = 1.0, sample_rate: int = 16_000) -> bytes:
    """Return a valid 16-bit mono PCM WAV buffer of silent audio."""
    n_samples = int(duration_s * sample_rate)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)          # 16-bit
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_samples)
    return buf.getvalue()


# ─────────────────────────────────────────────────────────────────────────────
# Check 1 — Path resolution
# ─────────────────────────────────────────────────────────────────────────────

print(SEP)
print("  CHECK 1 — ASR_MODEL_PATH resolution")
print(SEP)

try:
    from asr_model_path import MODEL_DIR, resolve_model_path  # noqa: E402

    resolved = resolve_model_path()
    info(f"Resolved path : {resolved}")
    check("Path exists", resolved.exists())
    check("Path is a directory", resolved.is_dir())
except EnvironmentError as exc:
    print(f"{FAIL}  resolve_model_path() raised EnvironmentError:\n        {exc}")
    failures.append("Path resolution")
except Exception as exc:
    print(f"{FAIL}  Unexpected error during path resolution:\n        {exc}")
    failures.append("Path resolution (unexpected)")


# ─────────────────────────────────────────────────────────────────────────────
# Check 2 — Required model files
# ─────────────────────────────────────────────────────────────────────────────

print()
print(SEP)
print("  CHECK 2 — Required model weight & config files")
print(SEP)

REQUIRED_FILES = [
    # Weights — safetensors preferred; pytorch_model.bin is the legacy format
    ("model.safetensors", "pytorch_model.bin"),          # at least one required
    ("tokenizer_config.json",),
    ("vocab.json",),
    ("config.json",),
    ("processor_config.json",),
]

OPTIONAL_FILES = [
    "added_tokens.json",
    "asr_engine.py",
    "audio_processor.py",
]

try:
    model_dir = MODEL_DIR
    for alternatives in REQUIRED_FILES:
        found = [f for f in alternatives if (model_dir / f).exists()]
        label = " or ".join(alternatives)
        check(
            f"File: {label}",
            bool(found),
            detail=f"Found: {found[0]}" if found else "NOT FOUND",
        )

    print()
    info("Optional helper files (model-folder inference scripts):")
    for fname in OPTIONAL_FILES:
        present = (model_dir / fname).exists()
        status = PASS if present else WARN
        print(f"{status}  {fname}")

    # Report file sizes for weight files
    for weight_name in ("model.safetensors", "pytorch_model.bin"):
        p = model_dir / weight_name
        if p.exists():
            size_mb = p.stat().st_size / 1024 / 1024
            info(f"{weight_name} size: {size_mb:.1f} MB")
            break

except Exception as exc:
    print(f"{FAIL}  Error during file checks:\n        {exc}")
    failures.append("File checks (unexpected error)")


# ─────────────────────────────────────────────────────────────────────────────
# Check 3 — Dummy inference (silent 1-second WAV)
# ─────────────────────────────────────────────────────────────────────────────

print()
print(SEP)
print("  CHECK 3 — Dummy silent-audio inference")
print(SEP)

try:
    from services.asr import transcribe_audio  # noqa: E402

    info("Generating 1 s of silent 16 kHz PCM WAV …")
    dummy_wav = _make_silent_wav(duration_s=1.0, sample_rate=16_000)

    info("Loading model (this may take a few seconds on first run) …")
    result = asyncio.run(transcribe_audio(dummy_wav, language="si"))

    check("transcribe_audio returned a dict", isinstance(result, dict))
    check(
        "'transcript' key present",
        "transcript" in result,
        detail=f"transcript={result.get('transcript')!r}",
    )
    check(
        "'confidence' key present",
        "confidence" in result,
        detail=f"confidence={result.get('confidence')}",
    )
    info(f"Full result: {result}")

except ImportError as exc:
    print(f"{FAIL}  Import error — are you running from the backend directory?\n        {exc}")
    failures.append("Dummy inference (import error)")
except Exception as exc:
    print(f"{FAIL}  Inference error:\n        {exc}")
    failures.append("Dummy inference (runtime error)")


# ─────────────────────────────────────────────────────────────────────────────
# Summary
# ─────────────────────────────────────────────────────────────────────────────

print()
print(SEP)
if not failures:
    print("  ALL CHECKS PASSED - ASR integration is working correctly.")
    sys.exit(0)
else:
    print(f"  {len(failures)} CHECK(S) FAILED:")
    for f in failures:
        print(f"    - {f}")
    print()
    print("  Tips:")
    print("    - Set ASR_MODEL_PATH to the model directory and re-run.")
    print("    - Run: pip install -r backend/requirements.txt")
    print("    - Check that the model weights exist at the resolved path.")
    sys.exit(1)
