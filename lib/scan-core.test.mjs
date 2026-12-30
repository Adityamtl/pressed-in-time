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

test('rate limit: Nth+1 request in a minute from same IP -> 429; other IP unaffected', async () => {
  const env = { ...ENV, SCAN_RATE_LIMIT_PER_MIN: '2' };
  const good = mockFetchJson(modelReply(JSON.stringify({ species: 'X y', collectionDate: null, locality: null, collector: null, catalog: null, latitude: null, longitude: null, phenophase: null, phenology: {}, confidence: {}, notes: null })));
  const ip = '203.0.113.77';
  assert.equal((await scanImage({ image: IMG }, env, good, { ip, now: 1000 })).status, 200);
  assert.equal((await scanImage({ image: IMG }, env, good, { ip, now: 2000 })).status, 200);
  const limited = await scanImage({ image: IMG }, env, good, { ip, now: 3000 });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.code, 'rate_limited');
  assert.ok(limited.body.retryAfterSec >= 1);
  assert.equal((await scanImage({ image: IMG }, env, good, { ip: '198.51.100.9', now: 3000 })).status, 200);
  // window rolls over after 60s
  assert.equal((await scanImage({ image: IMG }, env, good, { ip, now: 1000 + 61_000 })).status, 200);
});

test('origin allowlist: disallowed or missing Origin -> 403, allowed -> passes', async () => {
  const env = { ...ENV, SCAN_ALLOWED_ORIGINS: 'https://pressed-in-time.vercel.app, https://adityamtl.github.io' };
  const good = mockFetchJson(modelReply(JSON.stringify({ species: 'X y', collectionDate: null, locality: null, collector: null, catalog: null, latitude: null, longitude: null, phenophase: null, phenology: {}, confidence: {}, notes: null })));
  const denied = await scanImage({ image: IMG }, env, good, { ip: '192.0.2.5', origin: 'https://evil.example' });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, 'origin_not_allowed');
  const noOrigin = await scanImage({ image: IMG }, env, good, { ip: '192.0.2.7' });
  assert.equal(noOrigin.status, 403);
  assert.equal(noOrigin.body.code, 'origin_not_allowed');
  const ok = await scanImage({ image: IMG }, env, good, { ip: '192.0.2.6', origin: 'https://pressed-in-time.vercel.app' });
  assert.equal(ok.status, 200);
});

test('default endpoint/model are the tested Gemini config (works even without Vercel env overrides)', async () => {
  let seenUrl = null, seenBody = null;
  const spy = async (url, init) => {
    seenUrl = url; seenBody = JSON.parse(init.body);
    return { ok: true, status: 200, json: async () => modelReply(JSON.stringify({ species: 'X y', collectionDate: null, locality: null, collector: null, catalog: null, latitude: null, longitude: null, phenophase: null, phenology: {}, confidence: {}, notes: null })) };
  };
  const r = await scanImage({ image: IMG }, ENV, spy, { ip: '192.0.2.8' });
  assert.equal(r.status, 200);
  assert.equal(seenUrl, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(seenBody.model, 'gemini-3.5-flash-lite');
  assert.equal(r.body.model, 'gemini-3.5-flash-lite');
  assert.equal(seenBody.temperature, 0);
  assert.ok(Array.isArray(seenBody.messages[1].content) && seenBody.messages[1].content[1].image_url.url === IMG);
});

test('oversized image -> 413, nothing invented', async () => {
  const huge = 'data:image/jpeg;base64,' + 'A'.repeat(12_000_001);
  const r = await scanImage({ image: huge }, ENV, mockFetchJson(modelReply('{}')));
  assert.equal(r.status, 413);
  assert.equal(r.body.code, 'image_too_large');
  assert.equal(r.body.fields, undefined);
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
