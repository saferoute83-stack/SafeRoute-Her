/*
 * SafeHer Route — local notifications bridge for the packaged Android app ONLY.
 *
 * Injected into the packaged www/ by prepare-www.mjs; the website never ships it,
 * so the web app is unaffected (every method is a no-op there).
 *
 * Wraps @capacitor/local-notifications so the app can raise OS notifications that
 * appear even when the app is backgrounded / the screen is locked:
 *   - arrival ("You've arrived")
 *   - journey check-in reminders (scheduled ahead at the OS level, so they fire
 *     without the WebView being awake)
 *
 * These are LOCAL notifications generated on-device from the user's own journey —
 * no server, no push, nothing sent anywhere. Exposed as:
 *
 *   window.SafeHerNotify.isAvailable(): boolean
 *   await window.SafeHerNotify.ensurePermission(): boolean
 *   await window.SafeHerNotify.notifyNow({ id, title, body })
 *   await window.SafeHerNotify.scheduleAt({ id, title, body, atMs })
 *   await window.SafeHerNotify.cancel(ids: number[])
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
      try { return c.registerPlugin('LocalNotifications'); } catch (e) {}
    }
    return c.Plugins ? c.Plugins.LocalNotifications : undefined;
  }

  var LN = isNative() ? resolve() : undefined;
  var permission = null; // null = unknown, true/false once checked

  function available() {
    return !!(isNative() && LN && typeof LN.schedule === 'function');
  }

  function ensurePermission() {
    if (!available()) return Promise.resolve(false);
    if (permission === true) return Promise.resolve(true);
    var p;
    try {
      p = typeof LN.checkPermissions === 'function' ? LN.checkPermissions() : Promise.resolve({ display: 'prompt' });
    } catch (e) {
      p = Promise.resolve({ display: 'prompt' });
    }
    return p.then(function (res) {
      if (res && res.display === 'granted') { permission = true; return true; }
      return LN.requestPermissions().then(function (r) {
        permission = !!(r && r.display === 'granted');
        return permission;
      });
    }).catch(function () { return false; });
  }

  function notify(opts, schedule) {
    if (!available()) return Promise.resolve(false);
    return ensurePermission().then(function (ok) {
      if (!ok) return false;
      var n = {
        id: opts.id,
        title: opts.title,
        body: opts.body,
        smallIcon: 'ic_stat_icon', // falls back to app icon if absent
        channelId: 'safeher-journey',
      };
      if (schedule) n.schedule = schedule;
      return LN.schedule({ notifications: [n] }).then(function () { return true; }).catch(function () { return false; });
    });
  }

  var api = {
    isAvailable: available,
    ensurePermission: ensurePermission,
    notifyNow: function (opts) {
      // Fire ~immediately (a 1s delay avoids a race with channel creation).
      return notify(opts, { at: new Date(Date.now() + 1000), allowWhileIdle: true });
    },
    scheduleAt: function (opts) {
      if (!opts || typeof opts.atMs !== 'number' || opts.atMs <= Date.now()) {
        return Promise.resolve(false);
      }
      return notify(opts, { at: new Date(opts.atMs), allowWhileIdle: true });
    },
    cancel: function (ids) {
      if (!available() || !ids || !ids.length) return Promise.resolve();
      return LN.cancel({ notifications: ids.map(function (id) { return { id: id }; }) }).catch(function () {});
    },
  };

  if (typeof window !== 'undefined') {
    window.SafeHerNotify = api;
  }
})();
