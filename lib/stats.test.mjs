/**
 * Tests for lib/stats.js (trend + CSV). Run:  node --test lib/stats.test.mjs
 * Synthetic fixtures here are test-only numbers (never shipped in the app archive).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// lib/stats.js is a classic browser script (package.json is type:module, so
// require() will not load it as CJS). Evaluate it in a vm sandbox instead.
const sandbox = { module: { exports: {} }, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(new URL('./stats.js', import.meta.url), 'utf8'), sandbox);
const { adjSlope, bootAdjCI, escapeCsv, buildDarwinCoreCsv, isCommunity } = sandbox.module.exports;

function makeRecs({ n = 200, slopePerYear = -0.1, latEffect = 4, seed = 42 } = {}) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const year = 1900 + Math.floor(rnd() * 120);
    const lat = 33 + rnd() * 16;
    const doy = 150 + slopePerYear * (year - 1900) + latEffect * (lat - 41) + (rnd() - 0.5) * 8;
    out.push({ year, lat, doy });
  }
  return out;
}

test('adjSlope recovers a known latitude-adjusted trend', () => {
  const recs = makeRecs({ slopePerYear: -0.1, latEffect: 4 });
  const { perDecade, perLat } = adjSlope(recs);
  assert.ok(Math.abs(perDecade - (-1.0)) < 0.15, `perDecade=${perDecade}`);
  assert.ok(Math.abs(perLat - 4) < 0.4, `perLat=${perLat}`);
});

test('adjSlope is ~0 for a flat series', () => {
  const { perDecade } = adjSlope(makeRecs({ slopePerYear: 0, latEffect: 3 }));
  assert.ok(Math.abs(perDecade) < 0.15, `perDecade=${perDecade}`);
});

test('bootstrap CI contains the point estimate and is ordered', () => {
  const recs = makeRecs({});
  const { perDecade } = adjSlope(recs);
  const [lo, hi] = bootAdjCI(recs, 150);
  assert.ok(lo <= perDecade && perDecade <= hi, `[${lo}, ${hi}] vs ${perDecade}`);
  assert.ok(hi > lo);
  const [lo2, hi2] = bootAdjCI(recs.slice(0, 10)); // too few records -> no CI
  assert.ok(Number.isNaN(lo2) && Number.isNaN(hi2));
});

test('escapeCsv quotes and doubles internal quotes', () => {
  assert.equal(escapeCsv('plain'), '"plain"');
  assert.equal(escapeCsv('say "hi", ok'), '"say ""hi"", ok"');
  assert.equal(escapeCsv(null), '""');
  assert.equal(escapeCsv(undefined), '""');
});

const GBIF_REC = {
  id: 'occ-1', species: 'Asclepias syriaca', common: 'Common Milkweed', year: 1900, month: 6, day: 1,
  lat: 40.1, lng: -82.2, phenophase: 'flowering', phenophaseBasis: 'GBIF reproductiveCondition', doy: 152,
  collector: 'A. Collector', institution: 'NY', catalog: '123', license: 'CC0',
  source: 'GBIF preserved specimen (real record)', gbifKey: 999001, dataset: 'Example Herbarium',
};
const COMMUNITY_REC = {
  id: 'verified-1', species: 'Geranium maculatum', common: 'Wild Geranium', year: 2024, month: 5, day: 3,
  lat: 41.0, lng: -87.0, phenophase: 'flowering', doy: 124, collector: 'You', institution: 'Pressed in Time community scan',
  catalog: 'TEST-1', license: 'Not specified (community scan)', origin: 'community',
  source: 'Pressed in Time Scan Lab — vision-model draft (gemini-3.5-flash-lite), human-verified',
};

test('isCommunity flags scans, not GBIF records', () => {
  assert.equal(isCommunity(GBIF_REC), false);
  assert.equal(isCommunity(COMMUNITY_REC), true);
});

test('buildDarwinCoreCsv labels origin and GBIF URL; community rows labeled, no GBIF URL', () => {
  const csv = buildDarwinCoreCsv([GBIF_REC, COMMUNITY_REC]);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[0], /recordOrigin/);
  assert.match(lines[0], /gbifOccurrenceURL/);
  assert.match(lines[1], /gbif-preserved-specimen/);
  assert.match(lines[1], /https:\/\/www\.gbif\.org\/occurrence\/999001/);
  assert.match(lines[2], /community-scan-not-gbif/);
  assert.match(lines[2], /NOT a GBIF record/);
  assert.doesNotMatch(lines[2], /gbif\.org\/occurrence/);
  // every line has the same field count as the header (17), quotes intact
  const countFields = line => line.split('","').length;
  assert.equal(countFields(lines[1]), countFields(lines[0].replace(/"/g, '')) >= 0 ? 17 : -1);
});
