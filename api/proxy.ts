const requestHeaders = ['accept', 'content-type', 'cookie', 'origin', 'x-requested-with'];
const responseHeaders = ['content-type', 'content-disposition', 'retry-after'];

function offline() {
  return Response.json({ status: 'offline', error: 'Backend Offline' }, {
    status: 503, headers: { 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const incoming = new URL(request.url);
    const rewrittenPath = incoming.searchParams.get('__oxinvo_path');
    const pathname = incoming.pathname === '/api/proxy' && rewrittenPath
      ? '/api/' + rewrittenPath
      : incoming.pathname;
    incoming.searchParams.delete('__oxinvo_path');
    if (!pathname.startsWith('/api/') || pathname === '/api/proxy') {
      return new Response(null, { status: 404 });
    }
    if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD, POST, PUT, PATCH, DELETE' } });
    }
    let upstream: URL;
    try {
      const origin = new URL(process.env.API_UPSTREAM_URL ?? '');
      if (origin.protocol !== 'https:' || origin.host !== 'api.oxinvo.com' ||
          origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) return offline();
      upstream = new URL(origin.origin);
      upstream.pathname = pathname;
      if (!upstream.pathname.startsWith('/api/')) return new Response(null, { status: 404 });
      upstream.search = incoming.search;
    } catch {
      return offline();
    }

    const headers = new Headers();
    for (const key of requestHeaders) {
      const value = request.headers.get(key);
      if (value !== null) headers.set(key, value);
    }
    const shortRequest = upstream.pathname === '/api/health' || upstream.pathname.startsWith('/api/auth/');
    try {
      const response = await fetch(upstream, {
        method: request.method, headers, redirect: 'manual',
        signal: AbortSignal.timeout(shortRequest ? 5500 : 110_000),
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      });
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json') && !contentType.includes('text/csv')) return offline();
      if (response.status >= 300 && response.status < 400) return offline();
      const outgoing = new Headers({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      for (const key of responseHeaders) {
        const value = response.headers.get(key);
        if (value !== null) outgoing.set(key, value);
      }
      for (const cookie of response.headers.getSetCookie()) outgoing.append('set-cookie', cookie);
      return new Response(response.body, { status: response.status, headers: outgoing });
    } catch {
      return offline();
    }
  },
};
