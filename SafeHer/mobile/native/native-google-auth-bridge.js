/*
 * SafeHer Route — native Google Sign-In bridge for the packaged Android app ONLY.
 *
 * Injected into the packaged www/ by prepare-www.mjs; the website never ships it,
 * so the web app is unaffected (every method is a no-op there, and the web keeps
 * using Google Identity Services in AuthScreen.tsx).
 *
 * WHY native: Google blocks its OAuth / Identity Services sign-in inside embedded
 * WebViews ("disallowed_useragent"), so the GSI button cannot be used in the
 * packaged app. This wraps @codetrix-studio/capacitor-google-auth, which drives
 * the device's native Google Sign-In and returns a signed ID token.
 *
 * The ID token is requested with the server's WEB client id as the serverClientId
 * (passed at runtime to initialize), so its audience equals GOOGLE_CLIENT_ID on
 * the server. The existing POST /api/auth/google endpoint therefore accepts it
 * unchanged — no backend change. The token is then handed to api.googleLogin().
 *
 * Exposed as:
 *   window.SafeHerGoogleAuth.isAvailable(): boolean
 *   await window.SafeHerGoogleAuth.signIn(clientId): { idToken, email, name } | null
 *   await window.SafeHerGoogleAuth.signOut()
 */
(function () {
  'use strict';

  function cap() {
    return typeof window !== 'undefined' ? window.Capacitor : undefined;
  }
  function isNative() {
    var c = cap();
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
  }
  function resolve() {
    var c = cap();
    if (!c) return undefined;
    if (typeof c.registerPlugin === 'function') {
      try { return c.registerPlugin('GoogleAuth'); } catch (e) {}
    }
    return c.Plugins ? c.Plugins.GoogleAuth : undefined;
  }

  var GA = isNative() ? resolve() : undefined;
  var initializedFor = null; // client id the plugin was last initialized with

  function available() {
    return !!(isNative() && GA && typeof GA.signIn === 'function');
  }

  // Initialize once per client id. The runtime clientId is passed through to the
  // native requestIdToken(serverClientId), which sets the ID token's audience.
  function ensureInit(clientId) {
    if (!available() || !clientId) return Promise.resolve(false);
    if (initializedFor === clientId) return Promise.resolve(true);
    var opts = { clientId: clientId, scopes: ['profile', 'email'], grantOfflineAccess: false };
    try {
      var r = GA.initialize ? GA.initialize(opts) : Promise.resolve();
      return Promise.resolve(r).then(function () { initializedFor = clientId; return true; })
        .catch(function () { return false; });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  var api = {
    isAvailable: available,

    // Returns { idToken, email, name } on success, or null if unavailable /
    // cancelled. Throws only for a genuine sign-in error worth surfacing.
    signIn: function (clientId) {
      if (!available()) return Promise.resolve(null);
      return ensureInit(clientId).then(function (ok) {
        if (!ok) return null;
        return GA.signIn().then(function (user) {
          var auth = (user && user.authentication) || {};
          var idToken = auth.idToken || auth.id_token || null;
          if (!idToken) return null;
          return { idToken: idToken, email: user.email || '', name: user.name || user.displayName || '' };
        });
      });
    },

    signOut: function () {
      if (!available() || typeof GA.signOut !== 'function') return Promise.resolve();
      initializedFor = null;
      return Promise.resolve(GA.signOut()).catch(function () {});
    },
  };

  if (typeof window !== 'undefined') {
    window.SafeHerGoogleAuth = api;
  }
})();
