import { getPublicStats } from './_core.js';
import { guardPost, sendError, sendOk } from './_http.js';

/** POST /api/public-stats */
export default async function handler(req, res) {
  if (!guardPost(req, res, { limit: 60 })) return;
  try {
    const result = await getPublicStats();
    return sendOk(res, result);
  } catch (error) {
    return sendError(res, error);
  }
}
