# Graph Report - pressed-in-time  (2026-12-30)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 121 nodes · 230 edges · 12 communities (11 shown, 1 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8853f620`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- scan-core.mjs
- curate_real_data.py
- stats.test.mjs
- app.js
- init
- isCommunity
- renderTrend
- vercel.json
- package.json
- drawMap
- stats.js

## God Nodes (most connected - your core abstractions)
1. `init()` - 24 edges
2. `scanImage()` - 15 edges
3. `scanUpload()` - 10 edges
4. `isCommunity()` - 9 edges
5. `renderRecordsTable()` - 8 edges
6. `renderTrend()` - 8 edges
7. `fetch_species()` - 7 edges
8. `escHtml()` - 7 edges
9. `openDrawer()` - 7 edges
10. `drawMap()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `handler()` --calls--> `scanImage()`  [EXTRACTED]
  api/scan.mjs → lib/scan-core.mjs
- `handler()` --calls--> `scanImage()`  [EXTRACTED]
  netlify/functions/scan.mjs → lib/scan-core.mjs

## Import Cycles
- None detected.

## Communities (12 total, 1 thin omitted)

### Community 0 - "scan-core.mjs"
Cohesion: 0.18
Nodes (16): handler(), checkRateLimit(), confOrNull(), contentToText(), extractJson(), fail(), FIELD_KEYS, numOrNull() (+8 more)

### Community 1 - "curate_real_data.py"
Cohesion: 0.20
Nodes (7): fetch_species(), fetch_temps(), get(), license_ok(), main(), parse_phenophase(), slope_stats()

### Community 2 - "stats.test.mjs"
Cohesion: 0.17
Nodes (4): ENV, COMMUNITY_REC, GBIF_REC, sandbox

### Community 3 - "app.js"
Cohesion: 0.32
Nodes (11): buildForm(), confLabel(), exportCSV(), handleFile(), hideScanError(), prepareImageDataUrl(), renderScanSteps(), resetScanUI() (+3 more)

### Community 4 - "init"
Cohesion: 0.27
Nodes (12): copyText(), dayOfYearUTC(), formFields(), init(), syncYear(), togglePlay(), loadCommunityScans(), parseIsoDate() (+4 more)

### Community 5 - "isCommunity"
Cohesion: 0.33
Nodes (10): citationFor(), directImageUrl(), escHtml(), flowerSVG(), fmtDate(), imageSources(), isCommunity(), openDrawer() (+2 more)

### Community 6 - "renderTrend"
Cohesion: 0.29
Nodes (8): adjSlope(), bootAdjCI(), doyToLabel(), drawClimate(), gbifFlowering(), gbifOnly(), linReg(), renderTrend()

### Community 7 - "vercel.json"
Cohesion: 0.25
Nodes (7): maxDuration, env, VISION_API_URL, VISION_MODEL, functions, api/scan.mjs, $schema

### Community 8 - "package.json"
Cohesion: 0.29
Nodes (6): description, name, private, scripts, test, type

### Community 9 - "drawMap"
Cohesion: 0.40
Nodes (6): bloomForYear(), drawBloomCal(), drawMap(), filteredRecords(), recordsInView(), scheduleRecordsTable()

### Community 10 - "stats.js"
Cohesion: 0.53
Nodes (5): adjSlope(), bootAdjCI(), buildDarwinCoreCsv(), escapeCsv(), isCommunity()

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `scanImage()` connect `scan-core.mjs` to `stats.test.mjs`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `isCommunity()` (e.g. with `exportCSV()` and `renderRecordsTable()`) actually correct?**
  _`isCommunity()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Why does `init()` connect `init` to `app.js`, `isCommunity`, `renderTrend`, `drawMap`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `renderRecordsTable()` (e.g. with `isCommunity()` and `scheduleRecordsTable()`) actually correct?**
  _`renderRecordsTable()` has 2 INFERRED edges - model-reasoned connections that need verification._