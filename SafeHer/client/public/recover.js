// Only repeat visits to the public homepage. Never intercept an API call,
// tracker, account action or form submission. Nothing is stored or replayed.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET' ||
      request.url !== self.location.origin + '/') return;
  event.respondWith(openHome(request));
});

async function openHome(request) {
  for (const delay of [0, 900, 2500]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (request.signal.aborted) break;
    try {
      const response = await fetch(request);
      if (![502, 503, 504].includes(response.status)) return response;
      void response.body?.cancel();
    } catch { /* connectivity can return during a cold start */ }
    if (self.navigator.onLine === false) break;
  }
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reconnect to SafeHer Route</title>
    <style>body{font:1rem/1.5 system-ui;max-width:27rem;margin:15vh auto;padding:1rem;color:#193729}a{display:inline-block;background:#00664c;color:white;padding:.8rem 1.4rem;border-radius:.8rem}</style>
    <main><h1>SafeHer Route</h1><p>We couldn’t connect. Check your internet connection and try again in a moment.</p>
    <p>In an emergency, call local emergency services directly.</p><a href="/">Try again</a></main></html>`,
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
