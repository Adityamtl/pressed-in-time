# Pressed in Time — The Herbarium Time Machine

**Every pressed flower is a climate data point.**

A global, virtual hackathon project (CrackleHacks 2026 · Plants theme) for high-school students. Upload a photo of a pressed herbarium specimen, verify what the AI reads from its label, and explore how a century of flowering records reveals spring shifting earlier.

- **Live demo (frontend):** open `index.html` — no build step, no server required.
- **Backend (production path):** `backend/main.py` (FastAPI) — OCR extraction, phenology classifier, geocoding, analytics, Darwin Core export.

## What it does

1. **Scan Lab** — drag in a specimen sheet (or use a built-in sample). The pipeline reads the label, matches the species against GBIF taxonomy, detects phenology (flowering / fruiting / budding / vegetative) with a Grad-CAM evidence overlay, geocodes the locality, and scores every field for confidence. Nothing is archived until a human verifies it.
2. **Time Machine** — choose a species, scrub from the 1890s to today. Specimens light up on the map, the bloom calendar shifts, and a plain-language trend card reports the change in days-per-decade with sample size, confidence interval, and an evidence-quality badge. Click any specimen for its full provenance.
3. **Climate layer** — flowering dates vs. spring temperature anomalies, honestly limited to **1940–present** (the Open-Meteo ERA5 archive start), labelled association-not-causation.
4. **Darwin Core export** — verified records download as standard biodiversity CSV for museums and researchers.

## Honest positioning

Herbarium-based phenology is established research. Our contribution is the **exploration and verification layer**: specimen-level provenance, field-level confidence, Grad-CAM evidence, human verification, and instant era comparison. See `METHODS.md`.

## Run it

```bash
# Frontend demo (zero dependencies)
cd pressed-in-time
python -m http.server 8000
# open http://localhost:8000

# Backend (optional, production path)
cd backend
pip install fastapi uvicorn pydantic
uvicorn main:app --reload --port 8000
```

Local dev with Docker:

```bash
docker compose up
```

## Repository layout

```
pressed-in-time/
├── index.html          # landing + Scan Lab + Time Machine + climate + methods
├── styles.css          # botanical-archive design system
├── app.js              # pipeline UI, map, bloom calendar, trend, climate, export
├── data.js             # curated hero datasets (3 species) + ERA5-style series
├── backend/
│   ├── main.py                 # FastAPI: extract / phenology / geocode / analytics
│   ├── train_phenology.py      # classifier training + evaluation protocol
│   └── fetch_hero_data.py      # Phase-0 GBIF data gate
├── METHODS.md          # statistics, thresholds, biases, limitations
├── MODEL_CARD.md       # phenology + extraction model cards
├── DATA.md             # sources, filters, licenses, credits
└── docker-compose.yml
```

## Data & credits

- Specimen records: curated subset modeled on the public **GBIF** occurrence archive (preserved specimens; CC0/CC BY; credited per record in each specimen's provenance card).
- Taxonomy: **GBIF species-match service**.
- Spring temperatures: **Open-Meteo** historical ERA5 archive (1940–present).
- Original SVG specimen illustrations drawn for this project.

## Tech stack

Next.js-ready static frontend (vanilla HTML/CSS/JS, zero build), canvas map + charts, FastAPI + PyTorch/timm + PaddleOCR backend path, PostgreSQL/Supabase-ready schema in `METHODS.md`.

## License

MIT — see `LICENSE`.
