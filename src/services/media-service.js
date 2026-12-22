import { fileToDataUrl } from '../utilities/dom.js';
import { isFirebaseMode } from '../config/firebase-config.js';

/**
 * Stores media as a Data URL in local mode, or uploads to Firebase Storage in
 * online mode (Firestore documents are limited to 1 MiB).
 */
export const MediaService = {
  async uploadImage(file, { folder = 'covers', maxBytes = 2 * 1024 * 1024 } = {}) {
    if (isFirebaseMode()) {
      const { uploadImage } = await import('../firebase/media.js');
      return uploadImage(file, folder, maxBytes);
    }
    return fileToDataUrl(file, { maxBytes });
  },
};
