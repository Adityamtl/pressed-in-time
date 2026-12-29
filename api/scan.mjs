/**
 * Vercel serverless function: POST /api/scan
 * Body: {"image": "data:image/jpeg;base64,..."}
 *
 * The API key lives only in the server environment variable
 * VISION_API_KEY (set in the Vercel project settings) — never in frontend code.
 * Deploy: import this repo in Vercel, set VISION_API_KEY (+ optionally
 * VISION_API_URL / VISION_MODEL), and deploy. See README.md.
 */
import { scanImage } from '../lib/scan-core.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ status: 'error', code: 'method_not_allowed', error: 'Use POST with a JSON body {"image": dataUrl}.' });
    return;
  }
  let payload = req.body;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch { payload = null; }
  }
  const { status, body } = await scanImage(payload || {}, process.env);
  res.status(status).json(body);
}
