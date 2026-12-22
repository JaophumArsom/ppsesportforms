/**
 * Crypto helpers used for IDs, tracking secrets and admin passwords.
 *
 * WebCrypto (crypto.subtle) requires a secure context. Opening the app from a
 * local web server (http://localhost) or https fully enables it. A pure-JS
 * SHA-256 fallback keeps application tracking usable in environments without
 * SubtleCrypto. Password hashing intentionally requires WebCrypto.
 */

const encoder = new TextEncoder();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

export function randomSecret() {
  return `TRK-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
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

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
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

/* ------------------------------------------------------------------ */
/* SHA-256: WebCrypto with a compact pure-JS fallback                   */
/* ------------------------------------------------------------------ */

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(value, shift) {
  return (value >>> shift) | (value << (32 - shift));
}

function sha256Fallback(bytes) {
  const length = bytes.length;
  const bitLength = length * 8;
  const withPadding = new Uint8Array((((length + 9) >> 6) + 1) << 6);
  withPadding.set(bytes);
  withPadding[length] = 0x80;
  const view = new DataView(withPadding.buffer);
  view.setUint32(withPadding.length - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(withPadding.length - 4, bitLength >>> 0);

  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Uint32Array(64);

  for (let offset = 0; offset < withPadding.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) W[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  H.forEach((value, index) => outView.setUint32(index * 4, value));
  return out;
}

export async function sha256Bytes(bytes) {
  const subtle = getCrypto()?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', bytes);
    return new Uint8Array(digest);
  }
  return sha256Fallback(bytes);
}

export async function sha256Hex(value) {
  const bytes = typeof value === 'string' ? encoder.encode(value) : value;
  return bytesToHex(await sha256Bytes(bytes));
}

export async function hashTrackingSecret(code, secret) {
  return sha256Hex(`${String(code).trim().toUpperCase()}:${String(secret).trim().toUpperCase()}`);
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
