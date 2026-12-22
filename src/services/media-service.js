import { fileToDataUrl } from '../utilities/dom.js';
import { isFirebaseMode } from '../config/firebase-config.js';
import { ANSWER_IMAGE } from '../config/constants.js';
import { uuid } from '../utilities/crypto.js';

/**
 * Single media interface for both modes:
 * - Public brand/cover artwork -> MediaService.uploadImage (public/ in Storage or Data URL locally)
 * - Private applicant answer images -> MediaService.uploadAnswerImage / resolveImage
 *   Online: Firebase Storage path descriptor (admin-only read via getBlob, no public URL)
 *   Local:  Data URL stored in IndexedDB via the existing repositories
 */
export const MediaService = {
  async uploadImage(file, { folder = 'covers', maxBytes = 2 * 1024 * 1024 } = {}) {
    if (isFirebaseMode()) {
      const { uploadImage } = await import('../firebase/media.js');
      return uploadImage(file, folder, maxBytes);
    }
    return fileToDataUrl(file, { maxBytes });
  },

  async uploadAnswerImage(file, { maxBytes = ANSWER_IMAGE.maxBytes } = {}) {
    if (!ANSWER_IMAGE.types.includes(String(file?.type))) {
      throw new Error('รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP');
    }
    if (file.size > maxBytes) {
      throw new Error(`ไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุด ${Math.round(maxBytes / 1024 / 1024)} MB)`);
    }
    if (isFirebaseMode()) {
      const { uploadPrivateImage } = await import('../firebase/media.js');
      return uploadPrivateImage(file, { token: uuid().replace(/-/g, ''), maxBytes });
    }
    const url = await fileToDataUrl(file, { maxBytes, types: ANSWER_IMAGE.types });
    return { kind: 'data', url, name: String(file.name || 'image').slice(0, 120), type: file.type, size: file.size };
  },

  /** Turns a stored image descriptor into a displayable URL (admin viewing). */
  async resolveImage(descriptor) {
    if (!descriptor) return '';
    if (typeof descriptor === 'string') return descriptor;
    if (descriptor.kind === 'data' && descriptor.url) return descriptor.url;
    if (descriptor.kind === 'storage' && descriptor.path) {
      const { resolvePrivateImage } = await import('../firebase/media.js');
      return resolvePrivateImage(descriptor);
    }
    return '';
  },
};
