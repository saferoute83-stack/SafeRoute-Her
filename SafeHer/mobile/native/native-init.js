/*
 * SafeHer Route — native init for the packaged Android app ONLY.
 *
 * This file is copied into the packaged `www/` and injected into index.html by
 * mobile/scripts/prepare-www.mjs. It is NOT part of the website bundle, so the
 * web app is completely unaffected (the website never ships this file).
 *
 * It drives the Capacitor plugins through the native bridge (window.Capacitor),
 * exactly like client/src/services/nativeSms.ts already does — no bundler import,
 * no change to the shared React code. Every plugin is feature-detected, so a
 * missing plugin is a silent no-op rather than a crash.
 *
 * Responsibilities (Phase 1):
 *   - Hardware back button: navigate back if possible, otherwise exit.
 *   - Status bar: solid brand colour, light icons, content not drawn under it.
 *   - Keyboard: keep the focused input visible when the keyboard opens.
 *   - Splash screen: hide once the web app has painted.
 *   - Safe-area insets: expose them as CSS variables for notch/cutout spacing.
 */
(function () {
  'use strict';

  var BRAND = '#0E3B2E';

  function cap() {
    return typeof window !== 'undefined' ? window.Capacitor : undefined;
  }
  function isNative() {
    var c = cap();
    return !!(c && typeof c.isNativePlatform === 'function' && c.isNativePlatform());
  }
  function plugin(name) {
    var c = cap();
    return c && c.Plugins ? c.Plugins[name] : undefined;
  }
  function safe(fn) {
    try {
      var r = fn();
      if (r && typeof r.catch === 'function') r.catch(function () {});
    } catch (e) {
      /* never let native setup break the app */
    }
  }

  function setupStatusBar() {
    var StatusBar = plugin('StatusBar');
    if (!StatusBar) return;
    // Draw the web content below the status bar, with a solid brand bar + light icons.
    safe(function () { return StatusBar.setOverlaysWebView({ overlay: false }); });
    safe(function () { return StatusBar.setBackgroundColor({ color: BRAND }); });
    safe(function () { return StatusBar.setStyle({ style: 'DARK' }); }); // DARK = light icons on a dark bar
  }

  function setupBackButton() {
    var App = plugin('App');
    if (!App || typeof App.addListener !== 'function') return;
    safe(function () {
      return App.addListener('backButton', function (ev) {
        // Prefer in-app navigation; only leave the app from the root view.
        if ((ev && ev.canGoBack) || window.history.length > 1) {
          window.history.back();
        } else if (typeof App.exitApp === 'function') {
          App.exitApp();
        }
      });
    });
  }

  function setupKeyboard() {
    var Keyboard = plugin('Keyboard');
    if (!Keyboard || typeof Keyboard.addListener !== 'function') return;
    // When the keyboard opens, make sure the focused field is scrolled into view.
    safe(function () {
      return Keyboard.addListener('keyboardDidShow', function () {
        var el = document.activeElement;
        if (el && typeof el.scrollIntoView === 'function') {
          try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        }
      });
    });
  }

  function hideSplash() {
    var SplashScreen = plugin('SplashScreen');
    if (!SplashScreen || typeof SplashScreen.hide !== 'function') return;
    safe(function () { return SplashScreen.hide(); });
  }

  function exposeSafeAreaInsets() {
    // Make the OS safe-area insets available to CSS as --safe-area-inset-*,
    // so screens can pad around notches / cutouts / gesture bars if they choose.
    // (The web app ignores these variables unless it opts in, so this is inert
    // on the website and additive in the app.)
    var style = document.documentElement.style;
    var env = ['top', 'right', 'bottom', 'left'];
    env.forEach(function (side) {
      style.setProperty('--safe-area-inset-' + side, 'env(safe-area-inset-' + side + ', 0px)');
    });
  }

  function init() {
    if (!isNative()) return; // website / PWA: do nothing at all
    exposeSafeAreaInsets();
    setupStatusBar();
    setupBackButton();
    setupKeyboard();
    // Hide the splash a touch after first paint so there's no white flash.
    if (document.readyState === 'complete') {
      setTimeout(hideSplash, 150);
    } else {
      window.addEventListener('load', function () { setTimeout(hideSplash, 150); });
    }
  }

  // Capacitor injects window.Capacitor before our scripts run on native, but be safe.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
