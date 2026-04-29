const API_BASE = import.meta.env.VITE_API_URL || '/api';

export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot connect to API. Start backend with `npm run server`.');
  }

  const contentType = response.headers.get('content-type') || '';
  let data = {};
  let text = '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => ({}));
  } else {
    text = await response.text().catch(() => '');
  }
  if (!response.ok) {
    const isLikelyProxyBackendDown = (
      response.status === 500
      && !data.message
      && !text
      && API_BASE === '/api'
    );
    if (isLikelyProxyBackendDown) {
      throw new Error('Backend API is not reachable. Start backend with `npm run server` and ensure MongoDB is connected.');
    }
    const msg = data.message
      || text
      || `Request failed (${response.status}) on ${method} ${API_BASE}${path}`;
    const detail = data.detail ? ` (${data.detail})` : '';
    throw new Error(
      `${msg}${detail}`,
    );
  }
  return contentType.includes('application/json') ? data : { ok: true, raw: text };
}

export { API_BASE };
