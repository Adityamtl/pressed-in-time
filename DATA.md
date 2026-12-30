# Data — sources, filters, licenses

## Are the Time Machine records real or sample data?
**Real.** Every one of the 733 archived Time Machine records is a real GBIF preserved-specimen occurrence with a real collection date, coordinates, collector/institution metadata, license, and sheet image URL. There is no synthetic or sample data in the Time Machine archive. The hero sheet is itself a real CC0 GBIF specimen (Yale Peabody, 1892, occurrence 1038931943). Only the dropzone/fallback botanical motif is original SVG artwork, and it is not presented as a record. Scan Lab drafts come from the user's own uploaded photo or not at all. Verified Scan Lab records are clearly labeled **community scans** in the map, table, cards, and exports, and are excluded from every statistical calculation.

## Live sources used to build `data.js`
| Source | Use | Access |
|---|---|---|
| GBIF occurrence archive | preserved-specimen records + sheet images | api.gbif.org/v1/occurrence/search |
| Open-Meteo historical archive (ERA5) | spring temperature anomalies, **1940–present** | archive-api.open-meteo.com/v1/archive |

`data.js` is **generated** by `backend/curate_real_data.py` — do not hand-edit it. Re-run the script to refresh.

## Curation filters (hero datasets)
- `basisOfRecord = PRESERVED_SPECIMEN`, image required (`mediaType=StillImage`)
- Valid year/month/day and coordinates; study region **lat 33–49, lng −98…−68** (eastern North America); `countryCode` ∈ {US, CA}
- License CC0 or CC BY (occurrence license); credited per record in the app provenance drawer
- Era-bucketed sampling (20-year buckets, 1880–2020) so the archive spans the full period regardless of GBIF's recency-biased default ordering
- Deduplicated by occurrence ID

## Hero datasets (curated 2026-12-30; study region lat 33–49, lng −98…−68)
| Species | Records | Flowering | Span | Early (<1930) vs late (≥1990) mean DOY | Latitude-adjusted slope |
|---|---|---|---|---|---|
| *Asclepias syriaca* (Common Milkweed) | 265 | 224 | 1883–2024 | 201.1 → 190.1 (**−11.0 days**) | **−0.95 d/decade**, 95% CI [−1.53, −0.46] |
| *Geranium maculatum* (Wild Geranium) | 227 | 224 | 1884–2024 | 144.9 → 135.8 (**−9.1 days**) | **−0.76 d/decade**, 95% CI [−1.23, −0.27] |
| *Podophyllum peltatum* (Mayapple) | 241 | 221 | 1880–2024 | 133.6 → 136.0 (+2.4 days) | +0.43 d/decade, 95% CI [-0.16, 1.05] - **uncertain; shown as such** |

733 specimens total, every one with a sheet image. Latitude adjustment matters: northern populations flower several days later per degree, and raw trends are diluted by where collectors went. Mayapple's curated sample shows no clear adjusted trend — the app displays its evidence badge as “uncertain” rather than hiding it.

Every record carries its institution, catalog number, collector, license, GBIF dataset name, sheet image URL, and phenophase basis. Each record also stores `imageMd5`, the MD5 of its original GBIF media identifier (711 of 733 records; omitted for the 22 New York Botanical Garden sheets), so the app can request a resized HTTPS copy from GBIF's official occurrence image cache (`https://api.gbif.org/v1/image/cache/{96x|600x}/occurrence/{gbifKey}/media/{imageMd5}`). If the cache fails, the app falls back to the original URL (upgraded to HTTPS for legacy `http://` origins) and then to a neutral placeholder. NYBG's multi-MB originals timed out in GBIF's cache during the 2026-12-30 audit, so those 22 load directly over HTTPS. At that audit 688 of 711 cached 96× thumbnails responded successfully; the rest used the fallback path. Resizing changes only delivery, not the source image, credit, or license.

## Phenophase — read this
GBIF's `reproductiveCondition` is present on only some records. Per record, the app stores and displays the basis:
- **“GBIF reproductiveCondition”** — the holding herbarium recorded flowering/fruiting/budding. (220 of 733 records.)
- **“season proxy (species flowering window)”** — no condition recorded; phenophase inferred from collection month within the species' known flowering window. Labelled as an inference wherever shown. (513 of 733 records.) See `METHODS.md`.

The specimen, date, place, and image are real in both cases; only the flowering classification of the second group is inferred, and the basis is shown on every provenance card.

## How to cite a record
Every provenance card links to the record on GBIF: `https://www.gbif.org/occurrence/<gbifKey>` (e.g. https://www.gbif.org/occurrence/1503275156). Please cite the holding institution/dataset named on the card under its CC0/CC BY license. Dataset names are shown when GBIF provides them; institution codes (e.g. CM, UdeM, USF, NY) are as published by the source.

## Climate data
Real ERA5 daily `temperature_2m_mean` for a regional centroid (41°N, 80°W), aggregated over Mar–May per year, 1940–2024 (85 years), expressed as anomalies vs. the 1991–2020 baseline. The archive does not extend before 1940; the UI labels the chart 1940–present.

## Licenses & attribution
Occurrence data and images remain under their original CC0/CC BY terms; each GBIF specimen card names the institution/dataset and license and links to its GBIF occurrence page so credit travels with the record. Image resizing via GBIF's official occurrence image cache does not change those terms. The hero sheet is a real CC0 GBIF specimen (Yale Peabody, occurrence 1038931943), not an illustration. Only the dropzone/fallback botanical motif is an original SVG under the project MIT license, labelled as artwork. Community scans are user-submitted drafts saved in the browser only; they are marked “Not specified (community scan)” for license and carry no GBIF link.

## Privacy / sensitivity
Uploaded photos are downscaled and re-encoded in the browser (canvas JPEG), which strips EXIF metadata before upload to the scan function. Coordinates for sensitive taxa should be coarsened before republication.
