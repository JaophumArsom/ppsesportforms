/**
 * Gateway for the free Vercel API path.
 * Endpoints live in /api and use Firebase Admin with server-only env vars.
 */

async function post(path, body = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  if (!response.ok || !json?.ok) {
    const error = new Error(json?.error?.message || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
    error.name = 'OnlineGatewayError';
    error.code = json?.error?.code ?? `HTTP_${response.status}`;
    error.fields = json?.error?.fields ?? {};
    throw error;
  }
  return json.data;
}

export const vercelGateway = {
  async submit({ activityId, type, payload, consent = true }) {
    const data = await post('/api/submit-application', {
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
    return post('/api/track-application', { code, secret });
  },

  publicStats() {
    return post('/api/public-stats');
  },
};
