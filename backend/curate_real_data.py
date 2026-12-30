"""Curate REAL hero datasets from GBIF into ../data.js (frontend demo data).

Honesty rules (see METHODS.md / DATA.md):
- Only preserved specimens with images, precise dates, coordinates in
  the study region Eastern North America (lat 33-49, lng -98..-68), US/CA,
  CC0/CC BY license.
- Phenophase: taken from GBIF `reproductiveCondition` when present
  (basis "GBIF reproductiveCondition"). When absent, phenophase is assigned
  by collection-season proxy (basis "season proxy, species flowering window")
  and labelled as such per record — never silently presented as observed.
- Era-bucketed sampling (20-year buckets) so the archive spans the 1880s-2020s.
- Each sheet image gets `imageMd5` (MD5 of the original GBIF media identifier)
  so the app can request a resized copy from GBIF's official occurrence image
  cache over HTTPS. NYBG originals are excluded from the cache because GBIF's
  cache times out on them; the app loads those directly over HTTPS instead.
- Also pulls REAL spring temperatures from Open-Meteo ERA5 (1940-present,
  daily temperature_2m_mean aggregated Mar-May, anomaly vs 1991-2020).

Usage:  python curate_real_data.py [--per-era 14] [--out ../data.js]
"""
from __future__ import annotations
import argparse, datetime, hashlib, json, statistics, urllib.parse, urllib.request

GBIF = "https://api.gbif.org/v1/occurrence/search"
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
# GBIF's image cache times out fetching these multi-MB originals (HTTP 504);
# their own server supports HTTPS directly, so let the browser fetch them.
CACHE_SKIP_HOSTS = {"sweetgum.nybg.org"}

SPECIES = [
    {"id": "milkweed", "common": "Common Milkweed", "scientific": "Asclepias syriaca",
     "region": "Eastern North America", "flower_months": (5, 9),
     "inst": []},
    {"id": "geranium", "common": "Wild Geranium", "scientific": "Geranium maculatum",
     "region": "Eastern North America", "flower_months": (3, 7), "inst": []},
    {"id": "mayapple", "common": "Mayapple", "scientific": "Podophyllum peltatum",
     "region": "Eastern North America", "flower_months": (3, 6), "inst": []},
]
# Tighter study region (eastern deciduous forest belt) to reduce latitudinal
# noise in flowering dates; the app also fits a latitude-adjusted trend.
BBOX = (33, 49, -98, -68)  # latMin, latMax, lngMin, lngMax


def get(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "pressed-in-time/1.0 (hackathon curation)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read().decode())


def parse_phenophase(rec: dict, flower_months: tuple[int, int]) -> tuple[str, str] | None:
    cond = (rec.get("reproductiveCondition") or "").lower()
    if cond:
        if "flower" in cond:
            return "flowering", "GBIF reproductiveCondition"
        if "fruit" in cond:
            return "fruiting", "GBIF reproductiveCondition"
        if "bud" in cond:
            return "budding", "GBIF reproductiveCondition"
        if "vegetative" in cond or "sterile" in cond:
            return "vegetative", "GBIF reproductiveCondition"
        if "reproductive" in cond:
            return "flowering", "GBIF reproductiveCondition (reproductive)"
    m = rec.get("month")
    if m and flower_months[0] <= m <= flower_months[1]:
        return "flowering", "season proxy (species flowering window)"
    return None  # outside flowering window and no evidence: excluded from flowering archive


def license_ok(rec: dict) -> bool:
    lic = (rec.get("license") or "").lower()
    return ("publicdomain/zero" in lic or "/by/" in lic or "creativecommons.org/publicdomain" in lic)


def fetch_species(sp: dict, per_era: int) -> list[dict]:
    out: list[dict] = []
    seen: set[str] = set()
    for start in range(1880, 2021, 20):
        params = {
            "scientificName": sp["scientific"],
            "basisOfRecord": "PRESERVED_SPECIMEN",
            "hasCoordinate": "true", "hasYear": "true",
            "mediaType": "StillImage",
            "year": f"{start},{start + 19}",
            "limit": "300", "advanced": "false",
        }
        data = get(GBIF + "?" + urllib.parse.urlencode(params))
        # Prefer records whose phenophase the herbarium actually recorded.
        pool = sorted(data.get("results", []), key=lambda r: 0 if r.get("reproductiveCondition") else 1)
        picked = 0
        for r in pool:
            if picked >= per_era:
                break
            try:
                lat, lng = float(r["decimalLatitude"]), float(r["decimalLongitude"])
                y, mo, d = int(r["year"]), int(r["month"]), int(r["day"])
            except (KeyError, TypeError, ValueError):
                continue
            if not (BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lng <= BBOX[3]):
                continue
            if r.get("countryCode") not in ("US", "CA"):
                continue
            if not license_ok(r):
                continue
            oid = str(r.get("occurrenceID") or r.get("key") or "")
            if not oid or oid in seen:
                continue
            parsed = parse_phenophase(r, sp["flower_months"])
            if not parsed:
                continue
            phenophase, basis = parsed
            media = (r.get("media") or [{}])[0]
            image_url = (media.get("identifier") or "")[:300]
            doy = datetime.date(y, mo, d).timetuple().tm_yday
            seen.add(oid)
            row = {
                "id": oid if len(oid) < 80 else str(r.get("key", "")),
                "species": sp["scientific"], "common": sp["common"],
                "year": y, "month": mo, "day": d, "doy": doy,
                "lat": lat, "lng": lng,
                "phenophase": phenophase, "phenophaseBasis": basis,
                "collector": (r.get("recordedBy") or "Not recorded")[:80],
                "institution": (r.get("institutionCode") or r.get("datasetName") or "GBIF dataset")[:60],
                "dataset": (r.get("datasetName") or "")[:80],
                "catalog": (r.get("catalogNumber") or str(r.get("key", "")))[:40],
                "locality": (r.get("locality") or r.get("stateProvince") or "")[:60],
                "license": "CC0" if "zero" in (r.get("license") or "").lower() else "CC BY",
                "source": "GBIF preserved specimen (real record)",
                "imageUrl": image_url,
                "gbifKey": r.get("key"),
            }
            host = (urllib.parse.urlparse(image_url).hostname or "").lower()
            if image_url and host not in CACHE_SKIP_HOSTS:
                row["imageMd5"] = hashlib.md5(image_url.encode("utf-8")).hexdigest()
            out.append(row)
            if phenophase == "flowering":
                picked += 1
    out.sort(key=lambda x: x["year"])
    return out


def fetch_temps() -> list[dict]:
    """Real ERA5 spring (Mar-May) mean temperature anomaly, 1940-present,
    centroid of the study region (41N, -80). Baseline 1991-2020.
    Uses daily temperature_2m_mean from Open-Meteo's historical archive."""
    params = {
        "latitude": "41.0", "longitude": "-80.0",
        "start_date": "1940-01-01", "end_date": "2024-12-31",
        "daily": "temperature_2m_mean", "timezone": "America/New_York",
    }
    data = get(ARCHIVE + "?" + urllib.parse.urlencode(params))
    days = data.get("daily", {})
    times, temps = days.get("time", []), days.get("temperature_2m_mean", [])
    springs: dict[int, list[float]] = {}
    for t, v in zip(times, temps):
        if v is None:
            continue
        y, m = int(t[:4]), int(t[5:7])
        if m in (3, 4, 5):
            springs.setdefault(y, []).append(v)
    means = {y: statistics.fmean(v) for y, v in springs.items() if len(v) >= 80}
    base = statistics.fmean(means[y] for y in range(1991, 2021) if y in means)
    return [{"year": y, "anom": round(means[y] - base, 2)} for y in sorted(means)]


def slope_stats(recs: list[dict]) -> dict:
    fl = [r for r in recs if r["phenophase"] == "flowering"]
    early = [r["doy"] for r in fl if r["year"] < 1930]
    late = [r["doy"] for r in fl if r["year"] >= 1990]
    def avg(a): return round(statistics.fmean(a), 1) if a else None
    return {"n": len(recs), "flowering": len(fl), "decades": len({r["year"] // 10 for r in fl}),
            "earlyDOY": avg(early), "lateDOY": avg(late),
            "shiftDays": round(avg(late) - avg(early), 1) if early and late else None}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-era", type=int, default=28)
    ap.add_argument("--out", default="../data.js")
    args = ap.parse_args()

    datasets, stats = {}, {}
    for sp in SPECIES:
        recs = fetch_species(sp, args.per_era)
        datasets[sp["id"]] = recs
        stats[sp["id"]] = slope_stats(recs)
        print(sp["scientific"], stats[sp["id"]])

    temps = fetch_temps()
    print(f"temps: {len(temps)} years {temps[0]['year']}-{temps[-1]['year']} "
          f"first-anom={temps[0]['anom']:+.2f}C last-anom={temps[-1]['anom']:+.2f}C")

    header = """/* Pressed in Time — REAL curated hero datasets.
   Generated by backend/curate_real_data.py from live GBIF preserved-specimen
   records (US/CA, CC0/CC BY, with images) + Open-Meteo ERA5 spring temps.
   Phenophase basis is recorded per specimen (GBIF reproductiveCondition or
   labelled season proxy). Do not hand-edit; re-run the curation script. */
"""
    body = header + "(function(global){\n"
    body += "  const SPECIES = " + json.dumps({s["id"]: {k: v for k, v in s.items() if k != "inst"} for s in SPECIES}) + ";\n"
    body += "  const DATASETS = " + json.dumps(datasets) + ";\n"
    body += "  const TEMPS = " + json.dumps(temps) + ";\n"
    body += "  global.PIT = { SPECIES, DATASETS, TEMPS, REAL_DATA: true };\n})(window);\n"
    with open(args.out, "w", encoding="utf-8") as fh:
        fh.write(body)
    print("Wrote", args.out, f"({len(body)//1024} KB)")


if __name__ == "__main__":
    main()
