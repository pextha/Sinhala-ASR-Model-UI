"""
asr_model_path.py — Path resolver for the external Sinhala ASR model folder
=============================================================================
This module is the single source of truth for locating the Wav2Vec2 model
directory. It reads the ``ASR_MODEL_PATH`` environment variable, validates
the resolved path, and bootstraps ``sys.path`` so the model folder's helper
modules (``asr_engine``, ``audio_processor``, etc.) are importable.

Usage (inside the backend package):
    from asr_model_path import resolve_model_path, MODEL_DIR

Environment variables:
    ASR_MODEL_PATH
        Absolute or relative (to this file's parent) path to the external
        ASR model folder.  Defaults to the hard-coded fallback below.

Raises:
    EnvironmentError
        At import-time if the resolved directory does not exist on disk,
        so the FastAPI process fails loudly rather than silently.
"""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

logger = logging.getLogger(__name__)

# ── Default fallback (edit if you move the model folder) ────────────────────
# The production value should always come from the ASR_MODEL_PATH env var.
_DEFAULT_MODEL_PATH = Path(r"D:\Research\results\sinhala-asr-final-model-v2")

# ── This file lives at  <repo>/backend/asr_model_path.py  ───────────────────
_BACKEND_DIR = Path(__file__).resolve().parent


def resolve_model_path() -> Path:
    """Return a validated :class:`~pathlib.Path` to the ASR model directory.

    Resolution order:
        1. ``ASR_MODEL_PATH`` environment variable (absolute or relative to
           the backend directory).
        2. Hard-coded ``_DEFAULT_MODEL_PATH`` fallback above.

    Returns
    -------
    Path
        Resolved, existing directory that contains the Wav2Vec2 weights.

    Raises
    ------
    EnvironmentError
        If the resolved path does not exist or is not a directory.
    """
    raw = os.environ.get("ASR_MODEL_PATH", "").strip()

    if raw:
        candidate = Path(raw)
        # Treat relative paths as relative to the backend directory
        if not candidate.is_absolute():
            candidate = (_BACKEND_DIR / candidate).resolve()
    else:
        candidate = _DEFAULT_MODEL_PATH.resolve()
        logger.warning(
            "ASR_MODEL_PATH env var not set; falling back to default: %s",
            candidate,
        )

    if not candidate.exists():
        raise EnvironmentError(
            f"ASR model directory not found: {candidate!r}\n"
            "Set the ASR_MODEL_PATH environment variable to the correct path.\n"
            "Example (backend/.env):\n"
            "    ASR_MODEL_PATH=D:\\Research\\results\\sinhala-asr-final-model-v2"
        )
    if not candidate.is_dir():
        raise EnvironmentError(
            f"ASR_MODEL_PATH points to a file, not a directory: {candidate!r}"
        )

    return candidate


def _bootstrap_sys_path(model_dir: Path) -> None:
    """Insert *model_dir* into ``sys.path`` (idempotent).

    This lets the backend import the model-folder's helper modules
    (``asr_engine``, ``audio_processor``, etc.) without copying them.
    """
    model_str = str(model_dir)
    if model_str not in sys.path:
        sys.path.insert(0, model_str)
        logger.debug("Inserted ASR model dir into sys.path: %s", model_str)


# ── Module-level resolution ──────────────────────────────────────────────────
# Resolve once at import time so every module that does
#   ``from asr_model_path import MODEL_DIR``
# gets a validated Path immediately.
MODEL_DIR: Path = resolve_model_path()
_bootstrap_sys_path(MODEL_DIR)

logger.info("ASR model directory resolved: %s", MODEL_DIR)
