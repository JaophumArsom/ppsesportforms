/**
 * Crypto helpers used for IDs, verification codes and admin passwords.
 *
 * WebCrypto (crypto.subtle) requires a secure context. Opening the app from a
 * local web server (http://localhost) or https fully enables it.
 * Password hashing intentionally requires WebCrypto.
 */

const encoder = new TextEncoder();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class CryptoUnavailableError extends Error {
  constructor(message = 'เบราว์เซอร์นี้ไม่รองรับ WebCrypto กรุณาเปิดผ่าน localhost หรือ HTTPS') {
    super(message);
    this.name = 'CryptoUnavailableError';
  }
}

function getCrypto() {
  return typeof globalThis.crypto !== 'undefined' ? globalThis.crypto : null;
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  const cryptoObj = getCrypto();
  if (cryptoObj?.getRandomValues) {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function uuid() {
  const cryptoObj = getCrypto();
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function randomCode(length = 4, alphabet = ALPHABET) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/** Uniform 4-digit verification code (0000–9999) using rejection sampling. */
export function verifyCode(length = 4) {
  let out = '';
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < 250 && out.length < length) out += String(byte % 10);
    }
  }
  return out;
}

export function applicationCode(date = new Date()) {
  const yy = String(date.getFullYear() % 100).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `PPS-${yy}${mm}-${randomCode(4)}`;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function constantTimeEqual(a, b) {
  const left = String(a ?? '');
  const right = String(b ?? '');
  let mismatch = left.length === right.length ? 0 : 1;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    mismatch |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}

/* ------------------------------------------------------------------ */
/* Password hashing (PBKDF2-SHA256)                                     */
/* ------------------------------------------------------------------ */

const PBKDF2_ITERATIONS = 210000;

export { PBKDF2_ITERATIONS };

export async function hashPassword(password, { salt, iterations = PBKDF2_ITERATIONS } = {}) {
  const subtle = getCrypto()?.subtle;
  if (!subtle) throw new CryptoUnavailableError();
  const saltBytes = salt ? base64ToBytes(salt) : randomBytes(16);
  const keyMaterial = await subtle.importKey('raw', encoder.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
    keyMaterial,
    256,
  );
  return `pbkdf2-sha256$${iterations}$${bytesToBase64(saltBytes)}$${bytesToBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [algorithm, iterationsRaw, salt, expected] = stored.split('$');
  if (algorithm !== 'pbkdf2-sha256' || !salt || !expected) return false;
  const iterations = Number(iterationsRaw) || PBKDF2_ITERATIONS;
  try {
    const candidate = await hashPassword(password, { salt, iterations });
    return constantTimeEqual(candidate, stored);
  } catch {
    return false;
  }
}
