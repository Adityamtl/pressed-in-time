# Pressed in Time — The Herbarium Time Machine

**Every pressed flower is a climate data point.**

A hackathon project (CrackleHacks 2026 · Plants theme). Upload a photo of a pressed herbarium specimen and a serverless vision function drafts a record from its label for you to verify; then explore a century of real flowering records and watch spring shift earlier.

- **Live demo (Time Machine + static site):** https://adityamtl.github.io/pressed-in-time/ (GitHub Pages)
- **Scan Lab note:** GitHub Pages is static-only and cannot run the serverless scan function, so on that deployment the Scan Lab shows an honest "not available here" error and fills in nothing. Deploy to Vercel or Netlify (below) to enable scanning.

## What it does

1. **Scan Lab** — upload a specimen photo. The image is sent to a serverless function (`POST /api/scan`, in `api/` for Vercel or `netlify/functions/` for Netlify) which calls a vision model server-side and returns only what it could read from the photo: label fields with per-field confidence, and a phenology assessment from visible structures. Unreadable fields stay empty ("not read"), coordinates are returned only if printed on the label, and every failure (no key configured, model unreachable, nothing legible) is shown as an error with no invented data. The endpoint is rate-limited per client IP (`SCAN_RATE_LIMIT_PER_MIN`, default 20/min → HTTP 429) with an optional Origin allowlist. A human corrects and verifies the draft; verified scans persist in the browser as **community scans** — labeled everywhere, excluded from all trend/climate calculations, and labeled in exports.
2. **Time Machine** — choose a species, scrub from the 1890s to today. All 733 specimens are **real GBIF preserved-specimen records** (1880–2024, each with its sheet image, holding institution, catalog number, license, and a link to its GBIF occurrence). Specimens light up on the map, the bloom calendar shifts, and a trend card reports the latitude-adjusted change in days-per-decade with a bootstrap confidence interval and an evidence badge. Click any specimen for its full provenance — or use the accessible **Records in view** table below the map (keyboard/screen-reader friendly, with copyable citations).
3. **Climate layer** — flowering dates vs. real ERA5 spring temperature anomalies, honestly limited to **1940–present** (the Open-Meteo archive start), labelled association-not-causation.
4. **Darwin Core export** — the currently filtered records download as standard biodiversity CSV.

## Honest positioning

Herbarium-based phenology is established research. Our contribution is the **exploration and verification layer**: specimen-level provenance with GBIF citations, a vision-model draft that a human must verify (with errors shown, never hidden), and instant era comparison. See `METHODS.md`.

## Run it

```bash
# Static site only (Time Machine, climate, export work; Scan Lab will report
# that /api/scan is not running on a static host)
python -m http.server 8000
# open http://localhost:8000

# Tests: serverless scan (mocked model) + stats/CSV logic (no key/network needed)
node --test lib/scan-core.test.mjs lib/stats.test.mjs
```

### Enable the Scan Lab (serverless vision function)

The key is configured **server-side only** — it never appears in frontend code.

**Vercel:** import this repo as a new Vercel project, set environment variable
`VISION_API_KEY` (your key — never commit it), and deploy. `vercel.json`
preconfigures the tested endpoint/model (`VISION_API_URL` =
Google's OpenAI-compatible Gemini endpoint, `VISION_MODEL` =
`gemini-3.5-flash-lite`) and the function's 60s timeout; override them in
project settings if you use a different provider. Optionally set
`SCAN_RATE_LIMIT_PER_MIN` / `SCAN_ALLOWED_ORIGINS` (see `.env.example`).
The function in `api/scan.mjs` serves `POST /api/scan`. Use the Vercel URL as
the submission's live demo link so judges get a working Scan Lab. The Gemini
setup was tested live against a real 1892 herbarium sheet: the model read the
date, locality, catalog number, and phenology in ~7s and correctly left
coordinates null (they were not printed on the label).

**Netlify:** import this repo, set `VISION_API_KEY` in site environment
variables, and deploy. `netlify.toml` publishes the static site, registers
`netlify/functions/scan.mjs`, and redirects `/api/scan` to it.

Until a key is configured, the function returns HTTP 503
(`vision_not_configured`) and the page shows that error verbatim in spirit:
no fields are ever fabricated.

## Repository layout

```
pressed-in-time/
├── index.html              # landing + Scan Lab + Time Machine + climate + methods
├── styles.css              # botanical-archive design system
├── app.js                  # Time Machine, charts, export, Scan Lab client (fetch /api/scan)
├── data.js                 # GENERATED real datasets: 733 GBIF specimens + ERA5 spring anomalies
├── api/scan.mjs            # Vercel serverless function (POST /api/scan)
├── vercel.json             # Vercel function timeout config
├── netlify/functions/scan.mjs
├── netlify.toml            # Netlify static publish + /api/scan redirect
├── lib/scan-core.mjs       # shared scan logic (validation, rate limit, honest errors)
├── lib/scan-core.test.mjs  # node:test suite with mocked vision API (9 tests)
├── lib/stats.js            # trend + Darwin Core CSV logic (browser + tests)
├── lib/stats.test.mjs      # node:test suite for stats/CSV (6 tests)
├── backend/
│   └── curate_real_data.py # builds data.js from live GBIF + ERA5 APIs
├── .env.example            # server-side config names (no secrets)
├── METHODS.md              # statistics, thresholds, biases, limitations
├── DATA.md                 # sources, filters, licenses, citations
├── VIDEO_SCRIPT.md         # timed narration script for the demo video
├── screenshots/            # submission screenshots (hero, scan lab, time machine, …)
└── SUBMISSION.md           # Devpost fields + demo video beat sheet
```

## Data & credits

- **Time Machine specimens: real GBIF records, not sample data.** 733 preserved-specimen records (Common Milkweed, Wild Geranium, Mayapple; Eastern North America; 1880–2024), each with a sheet image, CC0/CC BY license, holding institution, and catalog number. Every provenance card links to the record's GBIF occurrence page (`https://www.gbif.org/occurrence/<key>`). Phenophase basis per record: from the herbarium's recorded reproductive condition (220 records) or a labelled season proxy (513 records) — see `DATA.md` and `METHODS.md`.
- **Spring temperatures:** Open-Meteo historical ERA5 archive (1940–present) — daily `temperature_2m_mean` aggregated Mar–May, anomalies vs. 1991–2020.
- Headline trends are latitude-adjusted: Milkweed −0.95 d/decade and Geranium −0.76 (95% CIs exclude zero); Mayapple is shown as uncertain.
- Illustrations (hero/dropzone artwork) are original SVGs and are labelled as artwork, not specimen records.

## Tech stack

Vanilla HTML/CSS/JS static frontend (zero build), Canvas map and charts, reusable serverless scan function (`api/` + `lib/`, Node ≥18 built-in `fetch`, no dependencies) calling an OpenAI-compatible vision API configured via server environment variables, GBIF occurrence API, Open-Meteo ERA5 archive.

## License

MIT — see `LICENSE`.
