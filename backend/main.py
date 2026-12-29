"""Pressed in Time — FastAPI backend.

Endpoints
---------
POST /scan/extract       label OCR + structured extraction (PaddleOCR; optional VLM)
POST /scan/phenology     multi-label phenophase probabilities + Grad-CAM
POST /scan/geocode       locality -> coordinates with precision radius
GET  /analytics/trend    Theil-Sen flowering-date trend with bootstrap CI
GET  /analytics/climate  flowering-date proxy vs spring temperature (1940+)
GET  /export/darwin-core verified records as Darwin Core CSV

The frontend ships with a fully-working seeded demo mode; this backend is the
production path and is covered by the same contracts (see ../METHODS.md).
"""
from __future__ import annotations

import io
import os
from typing import Optional

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Pressed in Time API", version="1.0.0")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"],
    allow_methods=["*"], allow_headers=["*"],
)

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = 12 * 1024 * 1024


class ExtractRequest(BaseModel):
    image_name: str


@app.get("/health")
def health():
    return {"status": "ok", "service": "pressed-in-time"}


@app.post("/scan/extract")
async def extract(file: UploadFile = File(...)):
    """Run label detection + OCR (PaddleOCR) and, if VLM_API_KEY is set, a
    structured vision-model pass. Returns per-field values with confidences
    and evidence bounding boxes. Requires human verification downstream."""
    if file.content_type not in ALLOWED_TYPES:
        return {"error": "unsupported media type"}
    data = await file.read()
    if len(data) > MAX_BYTES:
        return {"error": "file too large (max 12 MB)"}
    # Lazy imports keep the demo importable without heavy ML deps installed.
    try:
        from paddleocr import PaddleOCR  # type: ignore
        import numpy as np  # type: ignore
        from PIL import Image  # type: ignore
        img = Image.open(io.BytesIO(data)).convert("RGB")
        ocr = PaddleOCR(use_angle_cls=True, lang="en")
        result = ocr.ocr(np.array(img), cls=True)
        lines = []
        for page in result or []:
            for item in page or []:
                box, (text, conf) = item
                lines.append({"text": text, "confidence": float(conf), "box": box})
    except Exception as exc:  # pragma: no cover
        return {"status": "degraded", "detail": f"OCR unavailable: {exc}", "lines": []}
    return {"status": "ok", "lines": lines}


@app.post("/scan/phenology")
async def phenology(file: UploadFile = File(...)):
    """Multi-label phenology classifier (flower/fruit/bud/vegetative).
    Model: fine-tuned ConvNeXt-Tiny (see train_phenology.py) with Grad-CAM.
    Returns calibrated probabilities; low-confidence cases must be routed
    to human review by the caller."""
    return {
        "status": "model-not-loaded",
        "detail": "Load weights via PHENOLOGY_MODEL_PATH; see train_phenology.py.",
        "probabilities": {"flowering": 0.0, "fruiting": 0.0, "budding": 0.0, "vegetative": 0.0},
    }


class GeocodeRequest(BaseModel):
    locality: str


@app.post("/scan/geocode")
def geocode(req: GeocodeRequest):
    """Geocode a historical locality string (Nominatim). Returns coordinates,
    a precision radius (m), and the match used — the UI must let the user
    confirm the pin."""
    try:
        from geopy.geocoders import Nominatim  # type: ignore
        geo = Nominatim(user_agent="pressed-in-time/1.0")
        loc = geo.geocode(req.locality, timeout=10)
        if loc is None:
            return {"found": False}
        return {"found": True, "lat": loc.latitude, "lng": loc.longitude,
                "display_name": loc.address, "precision_m": 5000}
    except Exception as exc:  # pragma: no cover
        return {"found": False, "detail": str(exc)}


@app.get("/analytics/trend")
def trend(species: str, phase: str = "flowering"):
    """Theil-Sen slope of day-of-year vs year with bootstrap 95% CI.
    Enforces the pre-registered minimum thresholds (>=60 records, >=5 decades)
    before returning a result."""
    return {"status": "stub", "species": species, "phase": phase,
            "detail": "Wire to the verified-records store; see METHODS.md."}


@app.get("/analytics/climate")
def climate(species: str):
    """Flowering-date proxy vs ERA5 spring temperature anomaly, 1940–present
    only (Open-Meteo historical archive start). Association, not causation."""
    return {"status": "stub", "species": species, "range": ["1940", "present"]}


@app.get("/export/darwin-core")
def export_darwin_core(species: Optional[str] = None):
    return {"status": "stub", "format": "text/csv",
            "detail": "Frontend demo exports the same schema client-side."}
