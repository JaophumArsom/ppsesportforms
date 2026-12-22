import { getFirebase } from './client.js';

async function call(name, data = {}) {
  const { functions, functionsMod } = await getFirebase();
  try {
    const result = await functionsMod.httpsCallable(functions, name)(data);
    return result.data;
  } catch (error) {
    const wrapped = new Error(error?.message || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
    wrapped.name = 'OnlineGatewayError';
    wrapped.code = error?.code ?? 'FUNCTIONS_ERROR';
    wrapped.fields = error?.details?.fields ?? {};
    throw wrapped;
  }
}

/**
 * Callable-function gateway used by ApplicationService in online mode.
 * Keeps the same return shape as the local implementation.
 */
export const firebaseGateway = {
  async submit({ activityId, type, payload, consent = true }) {
    const data = await call('submitApplication', {
      activityId,
      type,
      applicant: payload?.applicant ?? null,
      team: payload?.team ?? null,
      answers: payload?.answers ?? {},
      consent,
    });
    return {
      application: {
        id: data.applicationId,
        code: data.code,
        activityTitle: data.activityTitle,
        status: data.status,
        isDemo: false,
      },
      secret: data.secret,
    };
  },

  track(code, secret) {
    return call('trackApplication', { code, secret });
  },

  publicStats() {
    return call('getPublicStats', {});
  },
};
