# Methods — Pressed in Time

## Research question
Have flowering times of selected species in Eastern North America shifted earlier over the past century, as recorded by herbarium specimens?

## Prior work
Herbarium-based phenology is an established method (specimens as dated phenological records). This project does **not** claim a new scientific method. Its contribution is making that record **explorable and verifiable**: specimen-level provenance with GBIF citations, a vision-model draft record that a human must verify, and interactive era comparison.

## Data
- **Source:** GBIF occurrence archive, curated by `backend/curate_real_data.py` into `data.js`. All 733 Time Machine records are real GBIF preserved-specimen occurrences (see `DATA.md` for filters and per-record citations); there is no synthetic/sample data in the archive.
- **Filters:** `basisOfRecord = PRESERVED_SPECIMEN`, image available, valid date, valid coordinates, license ∈ {CC0, CC BY}; cultivated records excluded where metadata allows; duplicates removed by occurrence ID / catalog number.
- **Hero species (frontend demo datasets):** Common Milkweed (*Asclepias syriaca*), Wild Geranium (*Geranium maculatum*), Mayapple (*Podophyllum peltatum*), Eastern North America.
- **Climate:** regional spring mean temperature anomaly from the Open-Meteo ERA5 historical archive. **Range: 1940–present only** — the archive does not extend to 1890. The specimen timeline spans the full record; only the climate overlay is restricted.

## Phenology proxy
Day-of-year of collection for specimens classified as **flowering**. This is a *proxy* for bloom timing, not a direct observation of peak bloom. Fruiting/budding records are analysed separately and never pooled into the flowering trend.

**How flowering status is assigned in the curated archive** (shown per record):
- From GBIF `reproductiveCondition` when the holding herbarium recorded it; otherwise
- by collection-season proxy (collection month within the species' flowering window), explicitly labelled as an inference in the provenance card.

**Real-data results (curated 2026-12-30, 733 specimens):** the headline trend is a **latitude-adjusted** OLS slope of day-of-year ~ year + latitude (northern sites flower later, so latitudinal sampling drift must be removed), with a bootstrap 95% CI. Milkweed −0.95 d/decade [−1.61, −0.47] and Geranium −0.76 [−1.22, −0.33] exclude zero; Mayapple +0.43 [−0.09, +1.04] does not and is badged “uncertain.” Raw era means are also shown. All three exceed the minimum thresholds (≥60 flowering; ≥5 decades).

## Statistics (pre-registered)
- **Trend:** latitude-adjusted OLS slope of day-of-year ~ year + latitude, expressed in days/decade, with a **bootstrap 95% confidence interval** (150 resamples in the browser).
- **Minimum thresholds:** a trend is shown only with ≥60 verified flowering records spanning ≥5 decades. The climate chart requires ≥8 years with post-1940 records. Otherwise the UI states the data are insufficient.
- **Era comparison:** mean flowering-date proxy for 1890s–1920s vs. 1990s–present, with sample sizes.
- **Climate relationship:** linear fit of yearly mean flowering-date proxy vs. spring temperature anomaly (1940+), reported with R² and labelled **association, not causation**. Temperature itself trends over time, so the relationship is not independent causal proof.

## Biases & limitations
- Collectors over-sample near institutions and in certain decades; record counts by decade/institution are shown.
- Geographic drift in collecting can mimic or mask phenological signal; claims are kept regional and species-specific.
- Collection date ≠ first flowering date; early/late-season collecting effort affects the proxy.
- Geocoding of historical localities carries uncertainty; a precision radius is stored and the pin must be user-confirmed.
- Vision-model reading of aged/handwritten labels fails sometimes; unreadable fields are returned as empty ("not read"), low-confidence values are flagged for review, and nothing is archived without human verification. If the scan function is unavailable or unconfigured, the page shows the error and fills in no fields at all — there is no fallback/demo data.

## Scan Lab
Uploaded photos are downscaled/re-encoded in the browser (EXIF stripped), then sent to the serverless function at `/api/scan` (`api/scan.mjs` on Vercel, `netlify/functions/scan.mjs` on Netlify; shared logic in `lib/scan-core.mjs`). The function calls an OpenAI-compatible vision API using a server-side-only environment variable (`VISION_API_KEY`; see `.env.example`). It returns only fields the model could actually read — coordinates only when printed on the label — with per-field confidence. Missing key → HTTP 503; unreadable model output → 502; nothing legible → 422. The logic is covered by `node --test lib/scan-core.test.mjs` (mocked model). No trained classifier is claimed: phenology probabilities are the vision model's assessment of the uploaded photo, presented for human review.

## Export
Verified records export as **Darwin Core CSV** downloaded from the browser (the Export button in the app).
