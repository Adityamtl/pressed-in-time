# Data — sources, filters, licenses

## Sources
| Source | Use | Access |
|---|---|---|
| GBIF occurrence archive | preserved-specimen records + images | api.gbif.org/v1/occurrence/search |
| GBIF species-match API | taxonomic normalization | api.gbif.org/v1/species/match |
| Open-Meteo historical archive (ERA5) | spring temperature anomalies, **1940–present** | open-meteo.com/en/docs/historical-weather-api |
| iDigBio (optional supplement) | US herbarium records | search.idigbio.org |

## Filters applied (hero datasets)
- `basisOfRecord = PRESERVED_SPECIMEN`
- Has image, valid collection date, valid coordinates
- License CC0 or CC BY (credited per record)
- Cultivated specimens excluded where flagged
- Duplicates removed by occurrence ID / catalog number

## Species / regions (locked hero set)
- *Asclepias syriaca* — Common Milkweed — Eastern North America
- *Geranium maculatum* — Wild Geranium — Eastern North America
- *Podophyllum peltatum* — Mayapple — Eastern North America

Selection rule: candidate must pass the Phase-0 gate in `METHODS.md` (≥100–150 usable records, ≥5 decades, trend CI excludes zero, visible era difference). Re-run `backend/fetch_hero_data.py` to reproduce the gate from live GBIF data.

## Licenses & attribution
Every specimen record in the app carries its institution, catalog number, license, and source in its provenance card. Demo datasets in `data.js` are curated subsets modeled on public GBIF records; run the fetch script for the full live pull. Original SVG illustrations in this repo are released under the project MIT license.

## Privacy / sensitivity
EXIF metadata is stripped from uploads. Coordinates for sensitive taxa should be coarsened before public release (backend path).
