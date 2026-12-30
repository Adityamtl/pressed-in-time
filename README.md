# Pressed in Time — The Herbarium Time Machine

**Every pressed flower is a climate data point.**

A hackathon project (CrackleHacks 2026 · Plants theme). Upload a photo of a pressed herbarium specimen and a serverless vision function drafts a record from its label for you to verify; then explore a century of real flowering records and watch spring shift earlier.

- **Live demo (Vercel, all features incl. Scan Lab):** https://pressed-in-time-two.vercel.app/
- **Static mirror (GitHub Pages):** https://adityamtl.github.io/pressed-in-time/ — Time Machine, climate, export and the Graphify graph work there; Scan Lab is unavailable on static hosts by design and says so honestly.
- **Demo video (2:31):** https://youtu.be/nu2c5wxhHis
- **Interactive codebase graph (Graphify):** https://pressed-in-time-two.vercel.app/graph.html

## What it does

1. **Scan Lab** — upload a specimen photo. The image is downscaled in the browser (which also strips EXIF) and sent to a serverless function (`POST /api/scan`, in `api/` for Vercel or `netlify/functions/` for Netlify) that calls a vision model server-side and returns only what it could read from the photo: label fields with per-field confidence, and a phenology assessment from visible structures. Unreadable fields stay empty ("not read"), coordinates are returned only if printed on the label, and every failure (no key configured, model unreachable, nothing legible, oversized image) is shown as an error with no invented data. The endpoint is rate-limited per client IP (`SCAN_RATE_LIMIT_PER_MIN`, default 20/min → HTTP 429) with an optional Origin allowlist. A human corrects and verifies the draft; verification is strict (exact archive species name, real calendar date 1882–2026, numeric coordinates in range, unsupported species rejected with a specific reason). Verified scans persist in the browser as **community scans** — labeled on the map, table, cards, and exports, and excluded from every trend, era, bloom-calendar, and climate calculation.
2. **Time Machine** — choose a species and phenophase filter, then scrub **1882–2026**. All **733 archived specimens are real GBIF preserved-specimen records** (1880–2024; each with its sheet image, holding institution, catalog number, license, and a link to its GBIF occurrence). Specimens light up on the map, the bloom calendar follows the selected year ± 10, and the trend card reports the latitude-adjusted change in days-per-decade with a bootstrap 95% confidence interval and an evidence badge. The trend, era comparison, and climate fit always use **GBIF flowering specimens only** and ignore the map/table phenophase filter (the card says so when a different filter is active). Click any specimen for its full provenance — or use the accessible **Records in view** table below the map (keyboard/screen-reader friendly, with copyable citations).
3. **Climate layer** — flowering dates vs. real ERA5 spring temperature anomalies, honestly limited to **1940–present** (the Open-Meteo archive start), labelled association-not-causation.
4. **Darwin Core export** — exactly the records shown in **Records in view** (selected species, phenophase, and collected up to the selected year) download as a 17-column Darwin Core CSV; community rows carry `recordOrigin = community-scan-not-gbif`, a "NOT a GBIF record" note, and no GBIF URL.

## Honest positioning

Herbarium-based phenology is established research. Our contribution is the **exploration and verification layer**: specimen-level provenance with GBIF citations, a vision-model draft that a human must verify (with errors shown, never hidden), and instant era comparison. See `METHODS.md`.

## Run it

```bash
# Static site only (Time Machine, climate, export work; Scan Lab will report
# that /api/scan is not running on a static host)
python -m http.server 8000
# open http://localhost:8000

# Tests: serverless scan (mocked model) + stats/CSV logic (17 tests, no key/network needed)
npm test
# or: node --test lib/scan-core.test.mjs lib/stats.test.mjs
```

### Enable the Scan Lab (serverless vision function)

The key is configured **server-side only** — it never appears in frontend code.

**Vercel:** this repo is deployed at https://pressed-in-time-two.vercel.app/ (import as a
new Vercel project, no build step, framework "Other"; set the environment variable
`VISION_API_KEY` — your Google AI Studio / Gemini key for the default configuration, never
commit it — and deploy). The tested endpoint and model are
the defaults **in code and in `vercel.json`** (`VISION_API_URL` = Google's
OpenAI-compatible Gemini endpoint, `VISION_MODEL` = `gemini-3.5-flash-lite`), so setting
only the key is enough; override `VISION_API_URL` / `VISION_MODEL` in project settings if
you use another OpenAI-compatible provider (`OPENAI_API_KEY` is also accepted as a key
variable name). Optionally set `SCAN_RATE_LIMIT_PER_MIN` (default 20) and
`SCAN_ALLOWED_ORIGINS` (comma-separated; when set, requests with a missing or
non-matching `Origin` get HTTP 403 — leave it unset to allow preview and custom domains).
`vercel.json` sets the function's `maxDuration` to 60s; `api/scan.mjs` serves
`POST /api/scan`. Use the Vercel URL as the submission's live demo link so judges get a
working Scan Lab. The Gemini configuration was tested live against a real 1892 herbarium
sheet: the model read the date, locality, catalog number, and phenology in ~7s and
correctly left coordinates null (they were not printed on the label).

**Netlify:** import this repo, set `VISION_API_KEY` in site environment variables, and deploy. `netlify.toml` publishes the static site, registers `netlify/functions/scan.mjs`, and redirects `/api/scan` to it. Endpoint and model default to the same tested Gemini configuration in code.

Until a key is configured, the function returns HTTP 503 (`vision_not_configured`) and the page shows that error verbatim in spirit: no fields are ever fabricated.

## Repository layout

```
pressed-in-time/
├── index.html              # landing + Scan Lab + Time Machine + climate + methods
├── styles.css              # botanical-archive design system
├── app.js                  # Time Machine, charts, export, Scan Lab client (fetch /api/scan)
├── data.js                 # GENERATED real datasets: 733 GBIF specimens + ERA5 spring anomalies
├── api/scan.mjs            # Vercel serverless function (POST /api/scan)
├── vercel.json             # Vercel function timeout + tested endpoint/model env defaults
├── netlify/functions/scan.mjs
├── netlify.toml            # Netlify static publish + /api/scan redirect
├── lib/scan-core.mjs       # shared scan logic (validation, rate limit, honest errors)
├── lib/scan-core.test.mjs  # node:test suite with mocked vision API (11 tests)
├── lib/stats.js            # trend + Darwin Core CSV logic (browser + tests)
├── lib/stats.test.mjs      # node:test suite for stats/CSV (6 tests)
├── backend/
│   └── curate_real_data.py # builds data.js from live GBIF + ERA5 APIs
├── .env.example            # server-side config names (no secrets)
├── METHODS.md              # statistics, thresholds, biases, limitations
├── DATA.md                 # sources, filters, licenses, citations
├── VIDEO_SCRIPT.md         # timed narration script for the demo video
├── screenshots/            # submission screenshots (hero, scan lab, time machine, …)
├── graph.html              # Graphify interactive codebase graph (shipped copy)
├── graphify-out/           # Graphify graph.json + GRAPH_REPORT.md (queryable)
└── SUBMISSION.md           # Devpost fields + demo video beat sheet
```

## Data & credits

- **Time Machine specimens: real GBIF records, not sample data.** 733 preserved-specimen records (Common Milkweed 265, Wild Geranium 227, Mayapple 241; Eastern North America; 1880–2024), each with a sheet image, CC0/CC BY license, holding institution, and catalog number. Every GBIF provenance card links to the record's GBIF occurrence page (`https://www.gbif.org/occurrence/<key>`). Phenophase basis per record: from the herbarium's recorded reproductive condition (220 records) or a labelled season proxy (513 records) — see `DATA.md` and `METHODS.md`.
- **Sheet images:** each archive record stores `imageMd5` (MD5 of its original GBIF media identifier) so the app requests resized 96× thumbnails and 600× card images from GBIF's official occurrence image cache over HTTPS. If the cache fails (or for the 22 New York Botanical Garden sheets, which the cache timed out on during the audit and which therefore have no `imageMd5`), the app falls back to the original image URL (upgraded to HTTPS) and then to a neutral placeholder. Credits and licenses are unchanged. Details in `DATA.md`.
- **Spring temperatures:** Open-Meteo historical ERA5 archive (1940–present) — daily `temperature_2m_mean` aggregated Mar–May, anomalies vs. 1991–2020.
- **Headline trends** (latitude-adjusted, bootstrap 95% CI, GBIF flowering specimens only, deterministic seed): Milkweed −0.95 days/decade [−1.53, −0.46], n=224; Geranium −0.76 [−1.23, −0.27], n=224; Mayapple +0.43 [−0.16, 1.05], n=221 — shown as uncertain. Sensitivity cuts: direction holds but size varies (table in `METHODS.md`).
- **Artwork:** the hero sheet is a real CC0 GBIF specimen (Yale Peabody, 1892, occurrence 1038931943), not an illustration. Only the dropzone/fallback botanical motif is an original SVG, labelled as artwork.

## Tech stack

Vanilla HTML/CSS/JS static frontend (zero build), Canvas map and charts, reusable serverless scan function (`api/` + `lib/`, Node ≥18 built-in `fetch`, no npm dependencies) calling an OpenAI-compatible vision API configured via server environment variables — tested default: Google Gemini `gemini-3.5-flash-lite` via the OpenAI-compatible endpoint — plus the GBIF occurrence API and Open-Meteo ERA5 archive used to build the archive. Codebase knowledge graph built with **Graphify** (CrackleHacks sponsor tool; code-only local AST pass).

## Codebase graph (Graphify)

The repo is mapped with [Graphify](https://github.com/Graphify-Labs/graphify) (`graphifyy` on PyPI) in **code-only mode**: tree-sitter AST parsing, fully local, no LLM and no API key. Current graph: **121 nodes · 230 edges · 12 communities** (95% EXTRACTED edges), most-connected node `init()` (24 edges), then `scanImage()` (15) and `scanUpload()` (10). Open [`graph.html`](graph.html) for the interactive force-directed graph (click nodes, filter by community), or read `graphify-out/GRAPH_REPORT.md`.

Regenerate after code changes:

```bash
pip install graphifyy        # or: uv tool install graphifyy
GRAPHIFY_BACKEND=none graphify extract . --code-only
GRAPHIFY_BACKEND=none graphify cluster-only .
cp graphify-out/graph.html graph.html
```

Query it instead of grepping, e.g. `graphify god-nodes`, `graphify explain scanImage`, `graphify query "what connects the scan function to the stats CSV export"`. Note: the browser↔stats link goes through the `window.PITStats` namespace, which AST extraction does not resolve as a call edge — the graph is honest about that boundary rather than inventing connections.

## License

MIT — see `LICENSE`.
