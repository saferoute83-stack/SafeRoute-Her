// Only repeat visits to the public homepage and immutable code. Never intercept an API call,
// tracker, account action or form submission. Nothing is stored or replayed.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.signal.aborted) return;
  if (request.mode === 'navigate' && request.url === self.location.origin + '/') {
    event.respondWith(homeOrHelp(request));
    return;
  }
  const url = new URL(request.url);
  if (url.origin === self.location.origin && !url.search &&
      ['style','script'].includes(request.destination) &&
      /^\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(url.pathname)) {
    event.respondWith(openAsset(request));
  }
});

// One short retry for a dropped transfer or gateway error. A 404 after
// deployment goes directly to the screen boundary. Never reload a live trip.
async function openAsset(request) {
  let initial;
  try {
    initial = await fetch(request);
    if (![502,503,504].includes(initial.status)) return initial;
  } catch { /* one retry */ }
  if (!request.signal.aborted && self.navigator.onLine !== false) {
    await new Promise(resolve => setTimeout(resolve,350));
    if (!request.signal.aborted) return fetch(request);
  }
  return initial || Response.error();
}

function waitForRetry(ms, signal) {
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort',finish);
      resolve();
    }
    signal.addEventListener('abort',finish,{once:true});
  });
}

async function openHome(request, signal, onWake) {
  const start = performance.now();
  let waking = false;
  for (let attempt=0; attempt<3 && !signal.aborted; attempt++) {
    // An idle Render instance can return an immediate no-deploy gateway
    // response. Reserve the last of the three attempts for the normal wake
    // window. Other outages still lead to a quick manual retry.
    if (attempt) {
      const delay = attempt===1 ? 900 : waking ? Math.max(0,17000-(performance.now()-start)) : 2500;
      if (delay) await waitForRetry(delay,signal);
      if (signal.aborted || self.navigator.onLine === false) break;
    }
    try {
      const response = await fetch(request,{signal});
      if (![502,503,504].includes(response.status)) return response;
      if (response.headers.get('x-render-routing')==='no-deploy') {
        waking=true;
        onWake();
      }
      void response.body?.cancel().catch(()=>{});
    } catch { /* connectivity can return during a cold start */ }
    if (self.navigator.onLine === false) break;
  }
  return new Response(helpPage(false),{status:503,headers:helpHeaders});
}

const helpHeaders = {
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};
function helpPage(waiting) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Reconnect to SafeHer Route</title>
    <style>
      body{font:1rem/1.5 system-ui;max-width:27rem;margin:12vh auto;padding:1rem;color:#193729;background:#f5fcf8}
      h1{color:#07583d}a{display:inline-block;color:#07583d;font-weight:bold;padding:.85rem}
      .call{background:#a61929;color:white;border-radius:.8rem}
      @media(prefers-color-scheme:dark){body{color:#f4faf7;background:#061d19}h1,a{color:#baf6d4}}
    </style>
    <main><h1>SafeHer Route</h1>
    <p>${waiting?'Connecting to SafeHer Route…':'We couldn’t connect. Check your connection and try again.'}</p>
    <p>In an emergency, call local emergency services directly. In India, dial 112.</p>
    <a href="tel:112" class="call">Call 112</a> <a href="/">Try again</a>
    ${waiting?'':'</main></html>'}`;
}

// A returning visitor can reach the dialler even while the gateway is
// waiting for a sleeping server. Only this public screen is synthesized.
// No cached account state, API requests, third-party resources or inline JS.
async function homeOrHelp(request) {
  const navigation = new AbortController();
  const stop = () => navigation.abort();
  request.signal.addEventListener('abort',stop,{once:true});
  const deadline = setTimeout(stop,75000);
  // Once the gateway confirms an idle service, show the emergency call
  // link immediately instead of waiting for the usual slow response timer.
  let showHelp;
  const waking = new Promise(resolve => { showHelp = () => resolve(null); });
  const pending = openHome(request,navigation.signal,showHelp).finally(()=>{
    clearTimeout(deadline);
    request.signal.removeEventListener('abort',stop);
  });
  let timer;
  const first = await Promise.race([pending,waking,
    new Promise(resolve => { timer=setTimeout(()=>resolve(null),1400); })]);
  clearTimeout(timer);
  if (first) return first;
  const encoder = new TextEncoder();
  let dismissed = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(helpPage(true)));
      void pending.then(response=>{
        if (response.body) void response.body.cancel().catch(()=>{});
        if (dismissed) return;
        // The fixed query bypasses this worker once, even on a slow link.
        // Never put a user-supplied URL or server content in this document.
        const ready = response.status === 200 && !response.redirected &&
          response.headers.get('content-type')?.startsWith('text/html');
        const tail = ready
          ? '<a href="/?recovered=1">Continue</a><meta http-equiv="refresh" content="0;url=/?recovered=1">'
          : '<p role="alert">Still unable to connect. Try again when the network is available.</p>';
        controller.enqueue(encoder.encode(tail+'</main></html>'));
        controller.close();
      });
    },
    cancel() { dismissed = true; stop(); }
  });
  return new Response(stream,{headers:helpHeaders});
}
