/*
 * SafeHer Route — background location bridge for the packaged Android app ONLY.
 *
 * Copied into the packaged www/ and injected into index.html by prepare-www.mjs.
 * The website never ships this file, so the web app is unaffected.
 *
 * Problem it solves (Phase 3): the app's screens use the WebView's
 * navigator.geolocation, which STOPS delivering updates when the screen locks or
 * the app is backgrounded. During an active journey or a live-location share we
 * must keep getting the user's position. This bridge wraps
 * @capacitor-community/background-geolocation, which runs an Android FOREGROUND
 * SERVICE with a persistent, user-visible notification and keeps delivering
 * locations while backgrounded / locked.
 *
 * It exposes a tiny, safe API on window for the app to call — but it tracks
 * NOTHING on its own. The app must explicitly start() when a journey/share
 * begins and stop() when it ends, so tracking is always tied to an action the
 * user took, and the notification makes it obvious tracking is on.
 *
 *   window.SafeHerBgGeo.isAvailable()            -> boolean
 *   window.SafeHerBgGeo.isTracking()             -> boolean
 *   await window.SafeHerBgGeo.start({ reason, onLocation, onError })
 *   await window.SafeHerBgGeo.stop()
 *
 * `reason` ("share" | "navigation") only changes the notification text.
 * `onLocation({latitude, longitude, accuracy, speed, bearing, time})` is called
 * for every fix. Honesty: this reports the device's real GPS only — it never
 * fabricates a position, and it stops the instant stop() is called (service +
 * notification removed), which the app must call on end-share / end-navigation /
 * permission withdrawal.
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

  // Resolve the plugin via the proper Capacitor proxy (handles callback methods
  // like addWatcher correctly), falling back to the raw Plugins map.
  function resolvePlugin() {
    var c = cap();
    if (!c) return undefined;
    if (typeof c.registerPlugin === 'function') {
      try { return c.registerPlugin('BackgroundGeolocation'); } catch (e) {}
    }
    return c.Plugins ? c.Plugins.BackgroundGeolocation : undefined;
  }

  var BG = isNative() ? resolvePlugin() : undefined;
  var watcherId = null;
  var starting = false;

  var MESSAGES = {
    share: {
      title: 'SafeHer Route — live location on',
      message: 'Your trusted contacts can see your location until you stop sharing.',
    },
    navigation: {
      title: 'SafeHer Route — navigating',
      message: 'Guiding you to your destination. Location is used for navigation.',
    },
  };

  var api = {
    isAvailable: function () {
      return !!(isNative() && BG && typeof BG.addWatcher === 'function');
    },
    isTracking: function () {
      return watcherId !== null;
    },
    start: function (opts) {
      opts = opts || {};
      if (!api.isAvailable()) {
        return Promise.resolve(false); // web / plugin missing: caller falls back to navigator.geolocation
      }
      if (watcherId !== null || starting) {
        return Promise.resolve(true); // already tracking — don't stack services
      }
      starting = true;
      var copy = MESSAGES[opts.reason] || MESSAGES.share;
      return new Promise(function (resolve) {
        try {
          BG.addWatcher(
            {
              backgroundTitle: copy.title,
              backgroundMessage: copy.message,
              requestPermissions: true,
              stale: false,
              // Only emit when the user has moved ~10m — keeps the service light on battery.
              distanceFilter: 10,
            },
            function (location, error) {
              if (error) {
                if (error.code === 'NOT_AUTHORIZED' && typeof opts.onError === 'function') {
                  opts.onError(error);
                }
                return;
              }
              if (location && typeof opts.onLocation === 'function') {
                opts.onLocation(location);
              }
            }
          ).then(function (id) {
            watcherId = id;
            starting = false;
            resolve(true);
          }).catch(function (e) {
            starting = false;
            if (typeof opts.onError === 'function') opts.onError(e);
            resolve(false);
          });
        } catch (e) {
          starting = false;
          if (typeof opts.onError === 'function') opts.onError(e);
          resolve(false);
        }
      });
    },
    stop: function () {
      if (!api.isAvailable() || watcherId === null) {
        watcherId = null;
        return Promise.resolve();
      }
      var id = watcherId;
      watcherId = null; // clear first so isTracking() is honest even if removal is slow
      return BG.removeWatcher({ id: id }).catch(function () {});
    },
  };

  // Stop the service if the page is being torn down, so it never outlives the app.
  if (typeof window !== 'undefined') {
    window.SafeHerBgGeo = api;
    window.addEventListener('beforeunload', function () {
      if (watcherId !== null) { try { BG.removeWatcher({ id: watcherId }); } catch (e) {} }
    });
  }
})();
