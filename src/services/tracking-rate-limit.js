/**
 * Best-effort client-side rate limit for public tracking lookups.
 *
 * On the Spark free plan there is no server-side endpoint, so client throttling
 * cannot stop a determined attacker who clears storage or uses another device.
 * Security therefore does NOT rely on this limiter: tracking lookups read only
 * the PII-free projection keyed by the application code (resolved from the
 * 4-digit verification code), never the applications collection.
 */
const STORAGE_KEY = 'pps.esports.tracking.attempts';
const WINDOW_MS = 60 * 1000;
const MAX_ATTEMPTS = 8;

function readAttempts() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const now = Date.now();
    return Array.isArray(parsed)
      ? parsed.filter((item) => Number.isFinite(item) && now - item < WINDOW_MS)
      : [];
  } catch {
    return [];
  }
}

function writeAttempts(timestamps) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(timestamps));
  } catch {
    /* storage may be blocked in private mode */
  }
}

export function checkTrackingLimit(now = Date.now()) {
  const attempts = readAttempts().filter((item) => now - item < WINDOW_MS);
  if (attempts.length < MAX_ATTEMPTS) return { allowed: true, retryAfter: 0 };
  const oldest = Math.min(...attempts);
  return {
    allowed: false,
    retryAfter: Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000)),
  };
}

export function recordTrackingFailure() {
  const attempts = readAttempts();
  attempts.push(Date.now());
  writeAttempts(attempts.slice(-MAX_ATTEMPTS));
  return checkTrackingLimit();
}

export function resetTrackingLimit() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
