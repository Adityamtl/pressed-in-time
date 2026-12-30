/**
 * Pressed in Time — serverless vision scan core.
 *
 * Platform-agnostic logic used by both deployment adapters:
 *   - Vercel:        api/scan.mjs
 *   - Netlify:       netlify/functions/scan.mjs  (redirected from /api/scan)
 *
 * Configuration (server-side environment variables ONLY — never in frontend code):
 *   VISION_API_KEY   API key for an OpenAI-compatible vision API (required)
 *                    (OPENAI_API_KEY is accepted as a fallback name)
 *   VISION_API_URL   Chat-completions endpoint
 *                    (default: Google's OpenAI-compatible Gemini endpoint;
 *                     override for another OpenAI-compatible provider)
 *   VISION_MODEL     Vision-capable model name (default: gemini-3.5-flash-lite,
 *                    tested against real herbarium labels)
 *   SCAN_RATE_LIMIT_PER_MIN  Per-client-IP requests per minute (default 20; HTTP 429 beyond)
 *   SCAN_ALLOWED_ORIGINS     Optional comma-separated Origin allowlist. When set,
 *                            requests without a matching Origin get HTTP 403.
 *
 * Honesty contract:
 *   - If no key is configured, returns 503. It NEVER invents fields.
 *   - If the model output is unparseable, returns 502.
 *   - If the model reads nothing legible, returns 422.
 *   - Coordinates are only returned when printed on the label itself.
 */

const DEFAULT_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_DATA_URL_CHARS = 12_000_000; // ~9 MB decoded image
const UPSTREAM_TIMEOUT_MS = 30_000;
const PHENOPHASES = ['flowering', 'fruiting', 'budding', 'vegetative'];
const FIELD_KEYS = ['species', 'collectionDate', 'locality', 'collector', 'catalog', 'phenophase', 'latitude', 'longitude'];

const SYSTEM_PROMPT = `You are transcribing a photo of a pressed herbarium specimen sheet and its paper label.

Strict rules:
- Transcribe ONLY text that is actually visible in the image. If a field is not legible or not present, return null for it. Never guess, infer, or fill in plausible values.
- collectionDate: return ISO format YYYY-MM-DD only if a full date (year, month, day) is legible on the label; otherwise null.
- latitude / longitude: return numbers ONLY if coordinates are explicitly printed on the label; otherwise null. Never estimate coordinates from a locality name.
- phenophase: judge only from reproductive structures actually visible on the specimen (flowers = flowering, fruits/seeds = fruiting, buds = budding, neither = vegetative). If you cannot tell, return null.
- phenology: probability estimates 0..1 for each of flowering, fruiting, budding, vegetative based on visible structures, or null values if you cannot assess.
- confidence: per-field confidence 0..1 (how legible/reliable that reading is), or null if the field was not read.
- notes: one short sentence describing anything illegible, ambiguous, or uncertain. Null if everything was clear.

Reply with ONLY a JSON object, no prose, in exactly this shape:
{"species":string|null,"collectionDate":string|null,"locality":string|null,"collector":string|null,"catalog":string|null,"latitude":number|null,"longitude":number|null,"phenophase":string|null,"phenology":{"flowering":number|null,"fruiting":number|null,"budding":number|null,"vegetative":number|null},"confidence":{"species":number|null,"collectionDate":number|null,"locality":number|null,"collector":number|null,"catalog":number|null,"phenophase":number|null,"latitude":number|null,"longitude":number|null},"notes":string|null}`;

function fail(status, code, message, extra) {
  return { status, body: { status: 'error', code, error: message, ...(extra || {}) } };
}

/* Best-effort per-instance rate limiting (fixed 60s window per client key).
   Serverless instances are ephemeral, so this shapes abuse per warm instance
   rather than guaranteeing a global limit — pair with the platform's own
   limits. Configure with SCAN_RATE_LIMIT_PER_MIN (default 20). */
const rateBuckets = new Map();
export function resetRateLimits() { rateBuckets.clear(); }
function checkRateLimit(key, env, nowMs) {
  const limit = Math.max(1, parseInt(env.SCAN_RATE_LIMIT_PER_MIN || '20', 10) || 20);
  const windowMs = 60_000;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) if (nowMs - v.start >= windowMs) rateBuckets.delete(k);
  }
  let b = rateBuckets.get(key);
  if (!b || nowMs - b.start >= windowMs) { b = { start: nowMs, count: 0 }; rateBuckets.set(key, b); }
  b.count += 1;
  if (b.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((b.start + windowMs - nowMs) / 1000)) };
  }
  return { ok: true };
}
function originAllowed(origin, env) {
  const allow = String(env.SCAN_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allow.length) return true; // allowlist not configured
  if (!origin) return false;      // allowlist configured: a matching Origin is required
  return allow.includes(origin);
}

function strOrNull(v, max = 200) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s || s.toLowerCase() === 'none' || s.toLowerCase() === 'null' || s.toLowerCase() === 'unknown') return null;
  return s.slice(0, max);
}

function numOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function confOrNull(v) {
  const n = numOrNull(v);
  if (n === null) return null;
  return Math.min(1, Math.max(0, n));
}

function validISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1500 || y > 2100) return null;
  return s;
}

function extractJson(text) {
  if (typeof text !== 'string') return null;
  try { return JSON.parse(text); } catch { /* fall through */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

function contentToText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map(p => (p && typeof p.text === 'string') ? p.text : '').join('');
  }
  return '';
}

/**
 * Scan one image data URL.
 * @param {{image?: unknown}} payload  parsed JSON request body
 * @param {object} env                 server environment (process.env)
 * @param {typeof fetch} [fetchImpl]   injectable for tests
 * @param {{ip?:string, origin?:string, now?:number}} [options]
 * @returns {Promise<{status:number, body:object}>}
 */
export async function scanImage(payload, env = {}, fetchImpl = fetch, options = {}) {
  const image = payload && typeof payload === 'object' ? payload.image : undefined;
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) {
    return fail(400, 'invalid_image', 'Expected JSON body {"image": "data:image/jpeg;base64,..."} with a JPEG, PNG, or WebP image.');
  }
  if (image.length > MAX_DATA_URL_CHARS) {
    return fail(413, 'image_too_large', 'Image is too large (max about 9 MB after encoding). Upload a smaller photo.');
  }
  if (!originAllowed(options.origin, env)) {
    return fail(403, 'origin_not_allowed', 'This scan endpoint only accepts requests from the configured site origin.');
  }
  const rate = checkRateLimit(String(options.ip || 'unknown'), env, typeof options.now === 'number' ? options.now : Date.now());
  if (!rate.ok) {
    return fail(429, 'rate_limited', `Too many scan requests from this client. Try again in ${rate.retryAfterSec} seconds.`, { retryAfterSec: rate.retryAfterSec });
  }

  const apiKey = env.VISION_API_KEY || env.OPENAI_API_KEY || '';
  if (!apiKey) {
    return fail(503, 'vision_not_configured',
      'Vision scanning is not configured on the server: no VISION_API_KEY is set in the serverless function environment. No fields were filled — nothing is invented when the model is unavailable.');
  }
  const url = env.VISION_API_URL || DEFAULT_URL;
  const model = env.VISION_MODEL || DEFAULT_MODEL;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  let upstream;
  try {
    upstream = await fetchImpl(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Transcribe this herbarium sheet photo following the rules. Reply with only the JSON object.' },
              { type: 'image_url', image_url: { url: image } },
            ],
          },
        ],
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    const timedOut = err && err.name === 'AbortError';
    return fail(timedOut ? 504 : 502, timedOut ? 'vision_timeout' : 'vision_unreachable',
      timedOut ? 'The vision model did not respond within 30 seconds. No fields were filled.'
               : 'Could not reach the vision model service. No fields were filled.');
  }
  clearTimeout(timer);

  if (!upstream.ok) {
    return fail(502, 'vision_upstream_error',
      `The vision model service returned HTTP ${upstream.status}. No fields were filled. Check the serverless function logs and the configured model/API settings.`);
  }

  let data;
  try { data = await upstream.json(); } catch {
    return fail(502, 'vision_bad_response', 'The vision model returned a response that could not be read. No fields were filled.');
  }
  const text = contentToText(data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '');
  const raw = extractJson(text);
  if (!raw || typeof raw !== 'object') {
    return fail(502, 'vision_bad_response', 'The vision model did not return a readable structured result. No fields were filled.');
  }

  const lat = numOrNull(raw.latitude);
  const lng = numOrNull(raw.longitude);
  const phenologyRaw = (raw.phenology && typeof raw.phenology === 'object') ? raw.phenology : {};
  const phenology = {};
  let phenologyUsable = false;
  for (const p of PHENOPHASES) {
    phenology[p] = confOrNull(phenologyRaw[p]);
    if (phenology[p] !== null) phenologyUsable = true;
  }
  const confRaw = (raw.confidence && typeof raw.confidence === 'object') ? raw.confidence : {};
  const confidence = {};
  for (const k of FIELD_KEYS) confidence[k] = confOrNull(confRaw[k]);

  const fields = {
    species: strOrNull(raw.species),
    collectionDate: validISODate(String(raw.collectionDate ?? '')),
    locality: strOrNull(raw.locality),
    collector: strOrNull(raw.collector),
    catalog: strOrNull(raw.catalog),
    latitude: (lat !== null && lat >= -90 && lat <= 90) ? lat : null,
    longitude: (lng !== null && lng >= -180 && lng <= 180) ? lng : null,
    phenophase: PHENOPHASES.includes(raw.phenophase) ? raw.phenophase : null,
  };

  const anyFieldRead = fields.species || fields.collectionDate || fields.locality ||
    fields.collector || fields.catalog || fields.phenophase ||
    fields.latitude !== null || fields.longitude !== null;
  if (!anyFieldRead) {
    return fail(422, 'nothing_legible',
      'The vision model could not read any field from this image (label may be too small, blurry, or out of frame). No fields were filled — try a closer, sharper photo of the sheet and its label.');
  }

  return {
    status: 200,
    body: {
      status: 'ok',
      source: 'vision-model',
      model,
      fields,
      confidence,
      phenology: phenologyUsable ? phenology : null,
      notes: strOrNull(raw.notes, 300),
    },
  };
}
