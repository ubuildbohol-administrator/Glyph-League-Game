export async function call(action, data, params = {}) {
  const query = new URLSearchParams({
    op: action,
    ...params
  });
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 9500);
  try {
    const options = {
      signal: abort.signal,
      credentials: 'same-origin',
      cache: 'no-store'
    };
    if (data !== undefined) {
      options.method = 'POST';
      options.headers = {
        'Content-Type': 'application/json',
        'X-Glyph-Client': '1'
      };
      options.body = JSON.stringify(data);
    }
    let response, payload;
    try {
      response = await fetch('/api/league?' + query, options);
      payload = await response.json();
    } catch {
      throw new Error('The league is offline. Check your connection or play practice.');
    }
    if (!response.ok) throw Object.assign(new Error(payload.error || 'Please try again.'), {
      status: response.status
    });
    return payload;
  } finally {
    clearTimeout(timer);
  }
}
