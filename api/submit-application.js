import { submitApplication } from './_core.js';
import { guardPost, readBody, sendError, sendOk } from './_http.js';

/** POST /api/submit-application */
export default async function handler(req, res) {
  if (!guardPost(req, res, { limit: 20 })) return;
  try {
    const result = await submitApplication(readBody(req), { authUid: null });
    return sendOk(res, result, 201);
  } catch (error) {
    return sendError(res, error);
  }
}
