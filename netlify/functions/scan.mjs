/**
 * Netlify serverless function: POST /.netlify/functions/scan
 * (netlify.toml redirects /api/scan here so the frontend uses one URL.)
 *
 * The API key lives only in the server environment variable
 * VISION_API_KEY (set in the Netlify site settings) — never in frontend code.
 */
import { scanImage } from '../../lib/scan-core.mjs';

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { status: 'error', code: 'method_not_allowed', error: 'Use POST with a JSON body {"image": dataUrl}.' }, { Allow: 'POST' });
  }
  let payload = null;
  try { payload = JSON.parse(event.body || 'null'); } catch { payload = null; }
  const forwarded = String((event.headers && event.headers['x-forwarded-for']) || '').split(',')[0].trim();
  const { status, body } = await scanImage(payload || {}, process.env, fetch, {
    ip: forwarded || 'unknown',
    origin: (event.headers && event.headers.origin) || '',
  });
  return jsonResponse(status, body);
}

function jsonResponse(statusCode, body, extraHeaders) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(extraHeaders || {}) };
  if (body.code === 'rate_limited' && body.retryAfterSec) headers['Retry-After'] = String(body.retryAfterSec);
  return { statusCode, headers, body: JSON.stringify(body) };
}
