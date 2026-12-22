import { getFirebase } from './client.js';
import { ANSWER_IMAGE } from '../config/constants.js';

/** Uploads cover/logo images to Firebase Storage and returns a public URL. */
export async function uploadImage(file, folder = 'covers', maxBytes = 2 * 1024 * 1024) {
  if (!file) throw new Error('ไม่พบไฟล์');
  if (!String(file.type).startsWith('image/')) throw new Error('ชนิดไฟล์ไม่ถูกต้อง');
  if (file.size > maxBytes) throw new Error('ไฟล์มีขนาดใหญ่เกินกำหนด');

  const { storage, storageMod } = await getFirebase();
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${String(file.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const ref = storageMod.ref(storage, `public/${folder}/${safeName}`);
  await storageMod.uploadBytes(ref, file, { contentType: file.type });
  return storageMod.getDownloadURL(ref);
}

function validateAnswerImage(file, maxBytes) {
  if (!file) throw new Error('ไม่พบไฟล์รูปภาพ');
  if (!ANSWER_IMAGE.types.includes(String(file.type))) {
    throw new Error('รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP');
  }
  if (file.size > maxBytes) {
    throw new Error(`ไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุด ${Math.round(maxBytes / 1024 / 1024)} MB)`);
  }
}

/**
 * Uploads a private applicant answer image to Firebase Storage.
 * Returns a Storage path descriptor (NOT a download URL). Download URLs are
 * bearer tokens that bypass Storage rules, so private images must never use
 * getDownloadURL(); admins read them with getBlob() under the admin claim.
 */
export async function uploadPrivateImage(file, { token, maxBytes = ANSWER_IMAGE.maxBytes } = {}) {
  validateAnswerImage(file, maxBytes);
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(String(token ?? ''))) {
    throw new Error('ไม่สามารถเริ่มอัปโหลดได้ กรุณาลองใหม่');
  }

  const { storage, storageMod } = await getFirebase();
  const ext = String(file.name || '').split('.').pop()?.toLowerCase();
  const safeExt = ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ? ext : 'png';
  const fileName = `answer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const path = `submissions/${token}/${fileName}`;
  await storageMod.uploadBytes(storageMod.ref(storage, path), file, { contentType: file.type });
  return {
    kind: 'storage',
    path,
    name: String(file.name || fileName).slice(0, 120),
    type: file.type,
    size: file.size,
  };
}

const blobUrlCache = new Map();

/** Resolves a private Storage descriptor into an object URL for signed-in admins. */
export async function resolvePrivateImage(descriptor) {
  const path = typeof descriptor === 'string' ? descriptor : descriptor?.path;
  if (!path || !/^submissions\/[A-Za-z0-9_-]{20,64}\/[A-Za-z0-9._-]{1,80}$/.test(path)) {
    throw new Error('ไม่พบไฟล์รูปภาพ หรือลิงก์ไม่ถูกต้อง');
  }
  if (blobUrlCache.has(path)) return blobUrlCache.get(path);

  const promise = (async () => {
    const { storage, storageMod } = await getFirebase();
    const blob = await storageMod.getBlob(storageMod.ref(storage, path));
    return URL.createObjectURL(blob);
  })();
  blobUrlCache.set(path, promise);
  try {
    return await promise;
  } catch (error) {
    blobUrlCache.delete(path);
    throw error;
  }
}
