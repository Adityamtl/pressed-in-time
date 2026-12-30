/* Pressed in Time — pure statistics + Darwin Core CSV logic.
   Shared by the browser app (window.PITStats) and node tests
   (lib/stats.test.mjs). No DOM access here. */
(function (global) {
  'use strict';

  /* Latitude-adjusted trend: OLS of DOY ~ year + latitude.
     Northern specimens flower later; without this term, latitudinal
     sampling drift masquerades as (or hides) a temporal shift.
     Returns { perDecade, perLat } in days. */
  function adjSlope(recs) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
    for (const r of recs) {
      const x = [1, r.year, r.lat];
      for (let i = 0; i < 3; i++) {
        b[i] += x[i] * r.doy;
        for (let j = 0; j < 3; j++) A[i][j] += x[i] * x[j];
      }
    }
    const M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < 3; c++) {
      let p = c;
      for (let i = c; i < 3; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      const tmp = M[c]; M[c] = M[p]; M[p] = tmp;
      const d0 = M[c][c] || 1e-9;
      for (let j = c; j < 4; j++) M[c][j] /= d0;
      for (let i = 0; i < 3; i++) {
        if (i === c) continue;
        const f = M[i][c];
        for (let j = c; j < 4; j++) M[i][j] -= f * M[c][j];
      }
    }
    return { perDecade: M[1][3] * 10, perLat: M[2][3] };
  }

  /* Seeded bootstrap 95% CI for the latitude-adjusted slope (deterministic). */
  function bootAdjCI(recs, B) {
    B = B || 150;
    const ts = [], n = recs.length;
    if (n < 20) return [NaN, NaN];
    let seed = 987654;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let b = 0; b < B; b++) {
      const sm = [];
      for (let i = 0; i < n; i++) sm.push(recs[Math.floor(rnd() * n)]);
      ts.push(adjSlope(sm).perDecade);
    }
    ts.sort((a, b) => a - b);
    return [ts[Math.floor(.025 * ts.length)], ts[Math.floor(.975 * ts.length)]];
  }

  function isCommunity(r) {
    return r.origin === 'community' || !String(r.source || '').includes('GBIF preserved specimen');
  }

  function escapeCsv(v) {
    return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
  }

  const CSV_HEADER = ['occurrenceID', 'scientificName', 'commonName', 'eventDate', 'decimalLatitude', 'decimalLongitude',
    'phenophase', 'phenophaseBasis', 'dayOfYear', 'recordedBy', 'institutionCode', 'catalogNumber', 'license',
    'references', 'datasetName', 'recordOrigin', 'gbifOccurrenceURL'];

  /* Darwin Core CSV. Community scans are labeled via recordOrigin and a
     "Community scan ..." references note, and carry no GBIF URL. */
  function buildDarwinCoreCsv(recs) {
    const rows = recs.map(r => {
      const community = isCommunity(r);
      const origin = community ? 'community-scan-not-gbif' : 'gbif-preserved-specimen';
      const refs = community
        ? 'Community scan via Pressed in Time Scan Lab (vision-model draft, human-verified) — NOT a GBIF record; excluded from trend calculations'
        : (r.source || '') + (r.gbifKey ? ' — https://www.gbif.org/occurrence/' + r.gbifKey : '');
      return [
        r.id, r.species, r.common,
        r.year + '-' + String(r.month).padStart(2, '0') + '-' + String(r.day).padStart(2, '0'),
        r.lat, r.lng, r.phenophase, r.phenophaseBasis || (community ? 'vision-model assessment, human-verified in Scan Lab' : ''),
        r.doy, r.collector, r.institution, r.catalog, r.license, refs, r.dataset || '',
        origin, (!community && r.gbifKey) ? 'https://www.gbif.org/occurrence/' + r.gbifKey : '',
      ].map(escapeCsv).join(',');
    });
    return [CSV_HEADER.join(','), ...rows].join('\n');
  }

  const api = { adjSlope, bootAdjCI, isCommunity, escapeCsv, buildDarwinCoreCsv, CSV_HEADER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.PITStats = api;
})(typeof window !== 'undefined' ? window : globalThis);
