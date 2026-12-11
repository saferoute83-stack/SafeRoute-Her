// SafeHer Route — auth shim.
// Transparently attaches the stored JWT as an Authorization: Bearer header to
// same-origin /api/* requests, so the rest of the app's fetch() calls work
// unchanged once the user is logged in. Loaded before data.js/app.js.
(function () {
  const TOKEN_KEYS = ['safeher_jwt', 'safeher_user_session'];

  function getToken() {
    try {
      const direct = localStorage.getItem('safeher_jwt');
      if (direct) return direct;
      const sess = localStorage.getItem('safeher_user_session');
      if (sess) {
        const parsed = JSON.parse(sess);
        if (parsed && parsed.token) return parsed.token;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  // Expose helpers for the data layer to store/clear the token.
  window.SafeHerAuth = {
    setToken(token) { try { if (token) localStorage.setItem('safeher_jwt', token); } catch (e) {} },
    clearToken() { try { TOKEN_KEYS.forEach(k => localStorage.removeItem(k)); } catch (e) {} },
    getToken
  };

  const originalFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const isApi = url.startsWith('/api/') || url.includes(location.origin + '/api/');
      const token = getToken();
      if (isApi && token) {
        init = init || {};
        const headers = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
        if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
        init.headers = headers;
      }
    } catch (e) { /* fall through to a normal fetch */ }
    return originalFetch(input, init);
  };
})();
