// Safe reads only. Never retry a mutation, auth challenge, receipt or SOS send.
// A structured provider outage has its own UI. Only retry gateway failures or
// a server warming up, within the caller's original cancellation deadline.
export async function readRequest(url: string, options: Pick<RequestInit,'signal'|'headers'|'cache'> = {}) {
  const { signal } = options;
  for (let attempt = 0; ; attempt++) {
    let delay = attempt ? 1400 : 450;
    try {
      const response = await fetch(url, { ...options, method:'GET' });
      const retry = response.headers.get('retry-after');
      if (attempt >= 2 || ![502,503,504].includes(response.status) ||
          (response.status === 503 && !retry && response.headers.get('content-type')?.includes('application/json')) ||
          (retry && (!/^\d+$/.test(retry) || Number(retry) > 5))) return response;
      if (retry) delay = Math.max(delay,Number(retry) * 1000);
      void response.body?.cancel().catch(() => {});
    } catch (error) {
      if (attempt >= 2 || signal?.aborted || navigator.onLine === false) throw error;
    }
    await new Promise<void>((resolve,reject) => {
      const abort = () => { clearTimeout(timer); reject(new Error('Read cancelled')); };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort);
        resolve();
      }, delay);
      if (signal?.aborted) abort();
      else signal?.addEventListener('abort',abort,{once:true});
    });
  }
}
