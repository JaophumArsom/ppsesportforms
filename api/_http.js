/**
 * Small HTTP helpers for Vercel Serverless Functions.
 * A best-effort in-memory rate limiter runs per warm instance; for serious
 * abuse protection enable Firebase App Check or an edge rate limiter.
 */

const buckets = new Map();

function rateLimit(req, { limit = 30, windowMs = 60_000 } = {}) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const key = forwarded || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = buckets.get(key) ?? { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  buckets.set(key, entry);
  return entry.count <= limit;
}

export function guardPost(req, res, { limit = 30 } = {}) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: { message: 'Method Not Allowed' } });
    return false;
  }
  const length = Number(req.headers['content-length'] ?? 0);
  if (length > 250_000) {
    res.status(413).json({ ok: false, error: { message: 'ข้อมูลมีขนาดใหญ่เกินไป' } });
    return false;
  }
  if (!rateLimit(req, { limit })) {
    res.status(429).json({ ok: false, error: { message: 'คำขอถี่เกินไป กรุณารอสักครู่' } });
    return false;
  }
  return true;
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

export function sendOk(res, data, status = 200) {
  return res.status(status).json({ ok: true, data });
}

export function sendError(res, error) {
  const known = Number.isInteger(error?.status);
  const status = known ? error.status : 500;
  if (!known) console.error('[pps-api]', error);
  return res.status(status).json({
    ok: false,
    error: {
      message: known ? error.message : 'เกิดข้อผิดพลาดภายในระบบ',
      fields: error?.fields ?? {},
    },
  });
}
