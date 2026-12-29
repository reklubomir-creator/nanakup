// NaNakup: stable custom domain for the existing GitHub Pages application.
const origin = 'https://reklubomir-creator.github.io';
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
    if (url.pathname === '/' || url.pathname === '/nanakup') {
      url.pathname = '/nanakup/';
      return Response.redirect(url.href, 302);
    }
    if (!url.pathname.startsWith('/nanakup/')) return new Response('Not found', { status: 404 });
    // Never forward personal query parameters, cookies, credentials or referer.
    const upstream = new URL(url.pathname, origin);
    if (upstream.origin !== origin || !upstream.pathname.startsWith('/nanakup/')) return new Response('Not found', { status: 404 });
    const headers = new Headers();
    for (const key of ['accept', 'if-none-match', 'if-modified-since', 'range']) {
      const value = request.headers.get(key); if (value) headers.set(key, value);
    }
    const result = await fetch(upstream, { method: request.method, headers, redirect: 'manual' });
    const out = new Response(result.body, result);
    out.headers.delete('set-cookie');
    out.headers.set('X-Content-Type-Options', 'nosniff');
    if (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/deals-data.json')) {
      out.headers.set('Cache-Control', 'no-cache');
    }
    return out;
  }
};
