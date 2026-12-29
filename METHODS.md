# Methods — Pressed in Time

## Research question
Have flowering times of selected species in Eastern North America shifted earlier over the past century, as recorded by herbarium specimens?

## Prior work
Herbarium-based phenology is an established method (specimens as dated phenological records). This project does **not** claim a new scientific method. Its contribution is making that record **explorable and verifiable**: specimen-level provenance, field-level confidence, Grad-CAM evidence, human verification, and interactive era comparison.

## Data
- **Source:** GBIF occurrence archive (`backend/fetch_hero_data.py`).
- **Filters:** `basisOfRecord = PRESERVED_SPECIMEN`, image available, valid date, valid coordinates, license ∈ {CC0, CC BY}; cultivated records excluded where metadata allows; duplicates removed by occurrence ID / catalog number.
- **Hero species (frontend demo datasets):** Common Milkweed (*Asclepias syriaca*), Wild Geranium (*Geranium maculatum*), Mayapple (*Podophyllum peltatum*), Eastern North America.
- **Climate:** regional spring mean temperature anomaly from the Open-Meteo ERA5 historical archive. **Range: 1940–present only** — the archive does not extend to 1890. The specimen timeline spans the full record; only the climate overlay is restricted.

## Phenology proxy
Day-of-year of collection for specimens confirmed as **flowering**. This is a *proxy* for bloom timing, not a direct observation of peak bloom. Fruiting/budding records are analysed separately and never pooled into the flowering trend.

## Statistics (pre-registered)
- **Trend:** Theil–Sen slope of day-of-year vs. year, expressed in days/decade, with a **bootstrap 95% confidence interval** (200 resamples in the backend path; 120 in the browser demo).
- **Minimum thresholds:** a trend is shown only with ≥60 verified flowering records spanning ≥5 decades. The climate chart requires ≥8 years with post-1940 records. Otherwise the UI states the data are insufficient.
- **Era comparison:** mean flowering-date proxy for 1890s–1920s vs. 1990s–present, with sample sizes.
- **Climate relationship:** linear fit of yearly mean flowering-date proxy vs. spring temperature anomaly (1940+), reported with R² and labelled **association, not causation**. Temperature itself trends over time, so the relationship is not independent causal proof.

## Biases & limitations
- Collectors over-sample near institutions and in certain decades; record counts by decade/institution are shown.
- Geographic drift in collecting can mimic or mask phenological signal; claims are kept regional and species-specific.
- Collection date ≠ first flowering date; early/late-season collecting effort affects the proxy.
- Geocoding of historical localities carries uncertainty; a precision radius is stored and the pin must be user-confirmed.
- OCR on aged/handwritten labels fails sometimes; low-confidence fields are routed to human review, never auto-verified.

## Evaluation
See `MODEL_CARD.md` for the gold-set protocol and metrics (label extraction accuracy, phenology macro-F1, geocoding success, coverage–accuracy).

## Export
Verified records export as **Darwin Core CSV** (`backend/main.py`, `/export/darwin-core`; client-side equivalent in the demo).
