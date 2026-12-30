# Methods — Pressed in Time

## Research question
Have flowering times of selected species in Eastern North America shifted earlier over the past century, as recorded by herbarium specimens?

## Prior work
Herbarium-based phenology is an established method (specimens as dated phenological records). This project does **not** claim a new scientific method. Its contribution is making that record **explorable and verifiable**: specimen-level provenance with GBIF citations, a vision-model draft record that a human must verify, and interactive era comparison.

## Data
- **Source:** GBIF occurrence archive, curated by `backend/curate_real_data.py` into `data.js`. All 733 Time Machine records are real GBIF preserved-specimen occurrences (see `DATA.md` for filters and per-record citations); there is no synthetic/sample data in the archive.
- **Filters (applied by `backend/curate_real_data.py`):** `basisOfRecord = PRESERVED_SPECIMEN`, still image available, valid year/month/day, coordinates inside the study region (lat 33–49, lng −98…−68), `countryCode` ∈ {US, CA}, license ∈ {CC0, CC BY}, and a recorded phenophase (GBIF `reproductiveCondition` or the labelled season proxy). Duplicates are removed by occurrence ID. No cultivated-status filter is applied — the archive reflects what GBIF returned under these filters.
- **Study species (three archived datasets):** Common Milkweed (*Asclepias syriaca*), Wild Geranium (*Geranium maculatum*), Mayapple (*Podophyllum peltatum*), Eastern North America.
- **Climate:** regional spring mean temperature anomaly from the Open-Meteo ERA5 historical archive. **Range: 1940–present only** — that archive does not extend back across the specimen timeline. The specimen timeline spans the full record; only the climate overlay is restricted.

## Phenology proxy
Day-of-year of collection for specimens classified as **flowering**. This is a *proxy* for bloom timing, not a direct observation of peak bloom. Fruiting/budding records are analysed separately and never pooled into the flowering trend.

**How flowering status is assigned in the curated archive** (shown per record):
- From GBIF `reproductiveCondition` when the holding herbarium recorded it; otherwise
- by collection-season proxy (collection month within the species' flowering window), explicitly labelled as an inference in the provenance card.

**Real-data results (curated 2026-12-30, 733 specimens; values below match the deterministic browser output, rounded to 2 decimals):** the headline trend is a **latitude-adjusted** OLS slope of day-of-year ~ year + latitude (northern sites flower later, so latitudinal sampling drift must be removed), with a bootstrap 95% CI (150 resamples, fixed seed). Milkweed −0.95 d/decade [−1.53, −0.46] and Geranium −0.76 [−1.23, −0.27] exclude zero; Mayapple +0.43 [−0.16, +1.05] does not and is badged “uncertain.” Raw era means (before 1930 vs. 1990 onward) are also shown. All three exceed the minimum thresholds (≥60 GBIF flowering records; ≥5 decades).

### Sensitivity to the phenophase-basis cut
Re-fitting the same latitude-adjusted model on subsets (bootstrap 95% CI):

| Species | All flowering | GBIF reproductiveCondition only | Season-proxy only |
|---|---|---|---|
| Milkweed | −0.95 [−1.53, −0.46], n=224 | −1.17 [−2.27, 0.06], n=85 | −0.86 [−1.70, 0.16], n=139 |
| Geranium | −0.76 [−1.23, −0.27], n=224 | −1.32 [−2.61, −0.32], n=31 | −0.63 [−1.07, −0.15], n=193 |
| Mayapple | +0.43 [−0.16, 1.05], n=221 | −1.02 [−3.34, 1.19], n=40 | +0.47 [−0.03, 0.86], n=181 |

**Direction holds but size varies**: Milkweed and Geranium shift earlier in every cut, but the magnitude moves (e.g. Geranium −0.63 to −1.32 d/decade) and the smaller condition-only subsets have wide intervals. Mayapple remains uncertain in every cut. The headline number pools both bases with the basis disclosed per record; treat the pooled slope as an estimate with that range attached, not a point truth. Trend, era, and climate calculations always use **GBIF flowering specimens only**, regardless of the map/table phenophase filter. The bloom calendar follows the selected phenophase but still uses GBIF records only. Community scans (below) never enter any calculation.

## Statistics (pre-registered)
- **Trend:** latitude-adjusted OLS slope of day-of-year ~ year + latitude, expressed in days/decade, with a **bootstrap 95% confidence interval** (150 resamples, fixed seed, so the same data always gives the same interval). Computed on GBIF flowering specimens only; the map/table phenophase filter does not change it.
- **Minimum thresholds:** a trend is shown only with ≥60 GBIF flowering records spanning ≥5 decades. If either threshold fails, no slope is drawn and the card states the counts and the reason. The climate chart requires ≥8 years with post-1940 GBIF flowering records. Otherwise the UI states the data are insufficient.
- **Era comparison:** mean flowering-date proxy for specimens **before 1930** vs. **1990 onward**, with sample sizes. If either era is empty, the difference is not computed.
- **Climate relationship:** linear fit of yearly mean flowering-date proxy vs. spring temperature anomaly (1940+), using GBIF flowering specimens only, reported with R² and labelled **association, not causation**. Temperature itself trends over time, so the relationship is not independent causal proof.

## Biases & limitations
- Collectors over-sample near institutions and in certain decades; the app shows era sample sizes and each record's holding institution so this can be inspected.
- Geographic drift in collecting can mimic or mask phenological signal; claims are kept regional and species-specific.
- Collection date ≠ first flowering date; early/late-season collecting effort affects the proxy.
- Coordinates are as published by the source institution. The curated archive does not carry a coordinate-uncertainty/radius field and does not re-geocode localities; precision varies by record, and the map is a regional overview rather than a georeferencing product.
- Vision-model reading of aged/handwritten labels fails sometimes; unreadable fields are returned as empty ("not read"), low-confidence values are flagged for review, and nothing is archived without human verification. If the scan function is unavailable or unconfigured, the page shows the error and fills in no fields at all — there is no fallback/demo data.

## Scan Lab
Uploaded photos are downscaled/re-encoded in the browser (EXIF stripped), then sent to the serverless function at `/api/scan` (`api/scan.mjs` on Vercel, `netlify/functions/scan.mjs` on Netlify; shared logic in `lib/scan-core.mjs`). The function calls an OpenAI-compatible vision API using a server-side-only environment variable (`VISION_API_KEY`; `OPENAI_API_KEY` is accepted as a fallback name; see `.env.example`). It returns only fields the model could actually read — coordinates only when printed on the label — with per-field confidence. Missing key → HTTP 503; oversized image → 413; unreadable model output → 502; nothing legible → 422; upstream timeout → 504. Abuse shaping: per-client-IP rate limiting (`SCAN_RATE_LIMIT_PER_MIN`, default 20/min → HTTP 429 with `Retry-After`; best-effort per serverless instance) and an optional Origin allowlist (`SCAN_ALLOWED_ORIGINS`; when configured, requests with a missing or non-matching `Origin` → HTTP 403). Responses send `Cache-Control: no-store`. No trained classifier is claimed: phenology probabilities are the vision model's assessment of the uploaded photo, presented for human review. The logic is covered by `node --test lib/scan-core.test.mjs` (11 tests) and the trend/CSV logic by `node --test lib/stats.test.mjs` (6 tests) — mocked model, no key/network needed; shared browser module in `lib/stats.js`. The endpoint and model default in code **and** in `vercel.json` to Google's OpenAI-compatible Gemini endpoint with `gemini-3.5-flash-lite` (key only in server env), so a Vercel deploy with only `VISION_API_KEY` set uses the tested configuration. That configuration was exercised live against a real 1892 Yale Peabody sheet (GBIF occurrence 1038931943): it returned the correct collection date (1892-07-20), locality, and catalog number, left coordinates null, and assessed phenology from the visible structures — the draft-row errors a human verifier exists to catch (e.g. collector initials only, historical species name as printed).

Verified scans persist in the user's browser (`localStorage`) as **community scans**. Verification is strict and honest: the scientific name must exactly match one of the three archive species (case/whitespace normalized to the archive name); the date must be a real calendar date from 1882 to 2026; latitude and longitude must be numeric and in range; unsupported names are rejected rather than silently filed under another species. After verification the Time Machine filters switch to the record's species, its phenophase (or “All phenophases” if none was assessed), and a year at least as late as the record, so the new record is actually visible in **Records in view**; coordinates outside the map bounds (lat 33–49, lng −98…−68) are counted as off-map and still appear in the table. Community scans are labeled on the map, table, and provenance card, labeled `community-scan-not-gbif` in CSV exports, and **excluded from all trend, era, bloom-calendar, and climate calculations** and from the ≥60-record threshold counts. Only GBIF preserved-specimen records drive published statistics.

## Export
Both Export buttons download a **Darwin Core CSV** from the browser containing exactly the records shown in **Records in view** for the current species, phenophase, and year (collected up to the selected year). The CSV has 17 columns (`occurrenceID`, `scientificName`, `commonName`, `eventDate`, `decimalLatitude`, `decimalLongitude`, `phenophase`, `phenophaseBasis`, `dayOfYear`, `recordedBy`, `institutionCode`, `catalogNumber`, `license`, `references`, `datasetName`, `recordOrigin`, `gbifOccurrenceURL`). GBIF rows carry `recordOrigin = gbif-preserved-specimen` and their GBIF occurrence URL; community scans carry `recordOrigin = community-scan-not-gbif`, a “NOT a GBIF record” references note, and an empty `gbifOccurrenceURL`. The export count next to the Export button is updated from the same Records in view set.

## Codebase graph (Graphify)

The codebase itself is mapped with [Graphify](https://github.com/Graphify-Labs/graphify) in code-only mode (local tree-sitter AST, `GRAPHIFY_BACKEND=none graphify extract . --code-only` + `graphify cluster-only .`): 121 nodes, 230 edges (95% EXTRACTED, 5% INFERRED), 12 communities at build time; most-connected nodes are `init()` (24 edges), `scanImage()` (15), and `scanUpload()` (10). The interactive graph ships as `graph.html` (linked from the Methods section) with the raw `graphify-out/graph.json` + `GRAPH_REPORT.md` committed for querying (`graphify god-nodes|explain|query`). Known limit, stated rather than hidden: the `window.PITStats` browser↔stats boundary is not resolved as a static call edge, so no path is claimed across it.
