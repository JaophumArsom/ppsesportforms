import { getFirebase } from './client.js';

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
