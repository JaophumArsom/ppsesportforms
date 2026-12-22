import { trackApplication } from './_core.js';
import { guardPost, readBody, sendError, sendOk } from './_http.js';

/** POST /api/track-application */
export default async function handler(req, res) {
  if (!guardPost(req, res, { limit: 40 })) return;
  try {
    const result = await trackApplication(readBody(req));
    return sendOk(res, result);
  } catch (error) {
    return sendError(res, error);
  }
}
