/**
 * Tests for the serverless scan core. Run:  node --test lib/scan-core.test.mjs
 * Uses a mocked vision API — no key or network needed.
 * Key behaviors under test: NEVER fabricates fields. Missing key -> 503,
 * unreadable model output -> 502, nothing legible -> 422.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanImage } from './scan-core.mjs';

const IMG = 'data:image/jpeg;base64,/9j/4AAQ';
const ENV = { VISION_API_KEY: 'test-key-not-a-real-secret' };

function mockFetchJson(obj, { ok = true, status = 200 } = {}) {
  return async () => ({ ok, status, json: async () => obj });
}
function modelReply(content) {
  return { choices: [{ message: { content } }] };
}

test('no API key configured -> 503, no fields invented', async () => {
  const r = await scanImage({ image: IMG }, {}, mockFetchJson(modelReply('{}')));
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'vision_not_configured');
  assert.equal(r.body.fields, undefined);
});

test('missing/invalid image -> 400', async () => {
  assert.equal((await scanImage({}, ENV, mockFetchJson(modelReply('{}')))).status, 400);
  assert.equal((await scanImage({ image: 'not-an-image' }, ENV, mockFetchJson(modelReply('{}')))).status, 400);
});

test('valid model JSON is normalized and passed through', async () => {
  const content = JSON.stringify({
    species: 'Asclepias syriaca', collectionDate: '1891-05-14', locality: 'Ohio, Franklin County',
    collector: 'E. W. Graves', catalog: 'HERB-42190', latitude: null, longitude: null,
    phenophase: 'flowering',
    phenology: { flowering: 0.93, fruiting: 0.03, budding: 0.03, vegetative: 0.01 },
    confidence: { species: 0.97, collectionDate: 0.94, locality: 0.71, collector: 0.88, catalog: 0.99, phenophase: 0.93, latitude: null, longitude: null },
    notes: 'Collector name partly faded.',
  });
  const r = await scanImage({ image: IMG }, ENV, mockFetchJson(modelReply(content)));
  assert.equal(r.status, 200);
  assert.equal(r.body.fields.species, 'Asclepias syriaca');
  assert.equal(r.body.fields.collectionDate, '1891-05-14');
  assert.equal(r.body.fields.latitude, null); // not printed on label -> stays null, never estimated
  assert.equal(r.body.phenology.flowering, 0.93);
  assert.equal(r.body.confidence.species, 0.97);
  assert.match(r.body.notes, /faded/);
});

test('model returning prose without JSON -> 502, nothing invented', async () => {
  const r = await scanImage({ image: IMG }, ENV, mockFetchJson(modelReply('This looks like a milkweed from Ohio in 1891.')));
  assert.equal(r.status, 502);
  assert.equal(r.body.fields, undefined);
});

test('model reading nothing legible -> 422', async () => {
  const empty = JSON.stringify({ species: null, collectionDate: null, locality: null, collector: null, catalog: null, latitude: null, longitude: null, phenophase: null, phenology: {}, confidence: {}, notes: 'too blurry' });
  const r = await scanImage({ image: IMG }, ENV, mockFetchJson(modelReply(empty)));
  assert.equal(r.status, 422);
  assert.equal(r.body.code, 'nothing_legible');
});

test('upstream HTTP error -> 502 without leaking the key', async () => {
  const r = await scanImage({ image: IMG }, ENV, mockFetchJson({}, { ok: false, status: 401 }));
  assert.equal(r.status, 502);
  assert.doesNotMatch(JSON.stringify(r.body), /test-key/);
});

test('invalid date / out-of-range coordinates from model are dropped to null', async () => {
  const content = JSON.stringify({ species: 'X y', collectionDate: '1891-13-40', locality: null, collector: null, catalog: null, latitude: 999, longitude: -82.0, phenophase: 'blooming', phenology: {}, confidence: {}, notes: null });
  const r = await scanImage({ image: IMG }, ENV, mockFetchJson(modelReply(content)));
  assert.equal(r.status, 200);
  assert.equal(r.body.fields.collectionDate, null);
  assert.equal(r.body.fields.latitude, null);
  assert.equal(r.body.fields.longitude, -82.0);
  assert.equal(r.body.fields.phenophase, null); // not in enum -> null, not guessed
});
