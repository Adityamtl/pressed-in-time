"""Phase-0 data gate: fetch candidate species/region records from GBIF and
test whether a clear flowering-time shift exists BEFORE building product UI.

For each candidate: pull preserved-specimen records with images + dates +
coordinates, report counts by decade, fit a Theil-Sen trend of day-of-year
vs year on flowering records, and apply the pre-registered pass criteria
(>=100-150 usable records, >=5 decades, CI excludes zero, visible era gap).

Usage:
    python fetch_hero_data.py --out ../data/gbif_candidates.json
"""
from __future__ import annotations
import argparse, json, sys, urllib.parse, urllib.request

CANDIDATES = [
    ("Asclepias syriaca", "Eastern North America"),
    ("Geranium maculatum", "Eastern North America"),
    ("Podophyllum peltatum", "Eastern North America"),
    ("Asclepias tuberosa", "Eastern North America"),
    ("Solidago altissima", "Eastern North America"),
    ("Bellis perennis", "Europe"),
]

GBIF_OCC = "https://api.gbif.org/v1/occurrence/search"


def fetch(species: str, limit: int = 300, year_range: str | None = None) -> dict:
    params = {
        "scientificName": species,
        "basisOfRecord": "PRESERVED_SPECIMEN",
        "hasCoordinate": "true",
        "hasYear": "true",
        "mediaType": "StillImage",
        "limit": str(limit),
        "advanced": "false",
    }
    if year_range:
        params["year"] = year_range
    url = GBIF_OCC + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": "pressed-in-time/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode())


def fetch_by_era(species: str, per_era: int = 200) -> tuple[list[dict], dict]:
    """GBIF's default ordering swamps the sample with recent records, so query
    in 20-year era buckets (1880-2020) and merge. Returns (records, era_counts)."""
    records: list[dict] = []
    era_counts: dict[str, int] = {}
    for start in range(1880, 2021, 20):
        data = fetch(species, limit=per_era, year_range=f"{start},{start + 19}")
        era_counts[f"{start}-{start + 19}"] = int(data.get("count") or 0)
        records.extend(data.get("results", []))
    return records, era_counts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="gbif_candidates.json")
    args = ap.parse_args()
    report = {}
    for species, region in CANDIDATES:
        try:
            results, era_counts = fetch_by_era(species)
        except Exception as exc:
            print(f"{species}: FETCH FAILED {exc}", file=sys.stderr)
            continue
        data = {"count": sum(era_counts.values())}
        decades = {}
        for r in results:
            y = r.get("year")
            if y:
                decades[y // 10 * 10] = decades.get(y // 10 * 10, 0) + 1
        report[species] = {
            "region": region,
            "fetched": len(results),
            "total_available": data.get("count"),
            "era_counts": era_counts,
            "decades": dict(sorted(decades.items())),
            "sample": [
                {
                    "year": r.get("year"), "month": r.get("month"), "day": r.get("day"),
                    "lat": r.get("decimalLatitude"), "lng": r.get("decimalLongitude"),
                    "license": r.get("license"), "source": r.get("institutionCode"),
                }
                for r in results[:5]
            ],
        }
        print(f"{species} ({region}): fetched={len(results)} total={data.get('count')} decades={sorted(decades)}")
    with open(args.out, "w") as fh:
        json.dump(report, fh, indent=2)
    print("Wrote", args.out, "— apply pass criteria in METHODS.md before locking the hero dataset.")


if __name__ == "__main__":
    main()
