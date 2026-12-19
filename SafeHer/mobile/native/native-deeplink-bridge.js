/*
 * SafeHer Route — email deep-link router for the packaged Android app ONLY.
 *
 * Injected into the packaged www/ by prepare-www.mjs; the website never ships it
 * (no-op there — the web reads the path straight from window.location at boot).
 *
 * The packaged WebView boots at https://localhost/, so a password-reset / verify
 * link tapped in an email does NOT arrive as window.location. Android App Links
 * (declared in the manifest) hand the opened URL to @capacitor/app instead:
 *   - cold start  -> App.getLaunchUrl()
 *   - warm start  -> App 'appUrlOpen' event
 *
 * For the email-action paths we publish the parsed { path, token } on
 * window.__SAFEHER_DEEPLINK__ and fire a 'safeher:deeplink' event. main.tsx reads
 * the global on boot and re-mounts on the event, so EmailAction opens in-app.
 * Any other URL is ignored (falls through to normal app navigation).
 */
(function () {
  'use strict';

  var EMAIL_PATHS = ['/reset-password', '/verify-email', '/confirm-email-change'];

  function cap() {
    return typeof window !== 'undefined' ? window.Capacitor : undefined;
  }
  function isNative() {
    var c = cap();
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
  }
  function resolveApp() {
    var c = cap();
    if (!c) return undefined;
    if (typeof c.registerPlugin === 'function') {
      try { return c.registerPlugin('App'); } catch (e) {}
    }
    return c.Plugins ? c.Plugins.App : undefined;
  }

  if (!isNative()) return;
  var App = resolveApp();
  if (!App) return;

  function handle(url) {
    if (!url || typeof url !== 'string') return;
    var path, token;
    try {
      var u = new URL(url);
      path = u.pathname;
      token = u.searchParams.get('token');
    } catch (e) {
      return;
    }
    if (EMAIL_PATHS.indexOf(path) === -1) return;
    window.__SAFEHER_DEEPLINK__ = { path: path, token: token };
    try { window.dispatchEvent(new Event('safeher:deeplink')); } catch (e) {}
  }

  // Cold start: the URL the app was launched with (if any).
  if (typeof App.getLaunchUrl === 'function') {
    App.getLaunchUrl().then(function (r) { if (r && r.url) handle(r.url); }).catch(function () {});
  }
  // Warm start: a link opened while the app is already running.
  if (typeof App.addListener === 'function') {
    App.addListener('appUrlOpen', function (data) { handle(data && data.url); });
  }
})();
