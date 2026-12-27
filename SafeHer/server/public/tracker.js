(function () {
    // Token is the last path segment of /t/<token>
    var token = (location.pathname.split('/').filter(Boolean).pop() || '').trim();
    var map, marker, accCircle, haveFix = false;
    var unavailable = false, polling = false, expires = 0;
    var lastUpdate = 0, ended = false, pollTimer = null, staleTimer = null;

    var el = function (id) { return document.getElementById(id); };
    var code = location.hash.slice(1);
    var confirmed = false;
    el('acknowledge').onclick = async function () {
      if (ended || confirmed || !code) return;
      var button = el('acknowledge');
      button.disabled = true;
      try {
        var r = await fetch('/api/share/' + encodeURIComponent(token) + '/acknowledge', {
          method: 'POST', headers: {'Content-Type':'application/json'}, body:JSON.stringify({code:code})
        });
        if (!r.ok || !(await r.json()).success) throw Error();
        confirmed = true;
        button.textContent = 'Receipt confirmed';
        el('receiptStatus').textContent = 'Your confirmation is available to the sender.';
      } catch (_) {
        el('receiptStatus').textContent = 'Could not confirm. Check the link and try again.';
        button.disabled = false;
      }
    };
    function fmtAgo(ts) {
      if (!ts) return '—';
      var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
      if (s < 5) return 'just now';
      if (s < 60) return s + 's ago';
      var m = Math.round(s / 60);
      return m + (m === 1 ? ' min ago' : ' mins ago');
    }

    function showOverlay(title, msg, isError) {
      ended = true;
      el('receiptPanel').hidden = true;
      el('openMaps').removeAttribute('href');
      el('who').textContent = '';
      el('dest').textContent = '';
      el('accuracy').textContent = '—';
      el('destWrap').style.display = 'none';
      if (map) { map.remove(); map = null; }
      if (pollTimer) clearInterval(pollTimer);
      if (staleTimer) clearInterval(staleTimer);
      el('overlay').classList.toggle('err', !!isError);
      el('overlayIcon').textContent = isError ? '⚠' : '✓';
      el('overlayTitle').textContent = title;
      el('overlayMsg').textContent = msg;
      el('overlay').classList.add('show');
      el('statusText').textContent = 'ENDED';
      el('statusDot').className = 'dot ended';
    }

    function setStatus(active) {
      if (ended) return;
      if (expires && Date.now() >= expires) {
        showOverlay('Sharing ended','This link has expired.',false);
        return;
      }
      var stale = unavailable || !navigator.onLine || !lastUpdate || (Date.now() - lastUpdate) >= 30000;
      el('subtitle').textContent = stale ? 'Waiting for a fresh location' : 'Sharing live location';
      el('statusDot').className = 'dot' + (stale ? ' stale' : '');
      el('statusText').textContent = stale ? 'WAITING…' : 'LIVE';
    }

    // ---- map rendering (same-origin Leaflet) ----
    function initLeaflet() {
      map = L.map('map', { zoomControl: true, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
    }
    function renderLeaflet(lat, lng, acc) {
      var icon = L.divIcon({ className: '', html: '<div class="live-pin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
      if (!marker) { marker = L.marker([lat, lng], { icon: icon }).addTo(map); }
      else { marker.setLatLng([lat, lng]); }
      if (acc) {
        if (!accCircle) accCircle = L.circle([lat, lng], { radius: acc, color: '#166534', weight: 1, fillColor: '#166534', fillOpacity: 0.12 }).addTo(map);
        else { accCircle.setLatLng([lat, lng]); accCircle.setRadius(acc); }
      }
      if (!haveFix) { map.setView([lat, lng], 16); haveFix = true; } else { map.panTo([lat, lng]); }
    }

    // ---- data ----
    var owner = 'A SafeHer user';
    function applyView(v) {
      if (ended || (v.current && v.current.at && v.current.at < lastUpdate)) return;
      unavailable = false;
      if (v.expiresAt) expires = v.expiresAt;
      el('subtitle').textContent = 'Sharing live location';
      if (v.ownerName) owner = v.ownerName;
      if (v.drill === true) el('practice').hidden = false;
      el('who').textContent = owner + ' is sharing their live location';
      if (v.destination && v.destination.name) { el('destWrap').style.display = ''; el('dest').textContent = v.destination.name; }
      if (v.current && typeof v.current.lat === 'number') {
        if (v.drill === false && /^[a-f0-9]{48}$/.test(code)) el('receiptPanel').hidden = false;
        lastUpdate = v.current.measuredAt || v.current.at || v.updatedAt || 0;
        el('updated').textContent = fmtAgo(lastUpdate);
        el('accuracy').textContent = v.current.accuracy ? ('±' + Math.round(v.current.accuracy) + ' m') : '—';
        el('openMaps').href = 'https://www.google.com/maps/search/?api=1&query=' + v.current.lat + ',' + v.current.lng;
        if (map) renderLeaflet(v.current.lat, v.current.lng, v.current.accuracy);
      } else {
        el('who').textContent = owner + ' is sharing — waiting for first GPS fix…';
      }
      setStatus(true);
    }

    function poll() {
      if (ended || polling || document.hidden) return;
      if (!navigator.onLine) { unavailable = true; setStatus(); return; }
      polling = true;
      var controller = new AbortController();
      var timeout = setTimeout(function(){controller.abort();},10000);
      fetch('/api/share/' + encodeURIComponent(token), { signal:controller.signal, headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.status === 200 && res.body.success) { applyView(res.body); }
          else if (res.status === 410) { showOverlay('Sharing ended', (res.body.ownerName || 'The user') + ' has stopped sharing their live location, or the link expired.', false); }
          else if (res.status === 404) { showOverlay('Link not found', 'This tracking link is invalid or has expired.', true); }
          else { unavailable = true; setStatus(); }
        })
        .catch(function () { unavailable = true; setStatus(); })
        .finally(function () { clearTimeout(timeout); polling = false; });
    }

    // ---- boot ----
    if (!token || token === 'tracker.html') { showOverlay('Invalid link', 'No tracking token was provided.', true); return; }

    try { initLeaflet(); } catch (_) {
      el('map').textContent = 'Map unavailable. Use the location link below.';
    }
    poll();
    window.addEventListener('online',poll);
    window.addEventListener('offline',function(){ unavailable = true; setStatus(); });
    document.addEventListener('visibilitychange',function(){ setStatus(); poll(); });
    pollTimer = setInterval(poll, 5000);
    staleTimer = setInterval(function () {
      el('updated').textContent = fmtAgo(lastUpdate);
      setStatus();
    }, 5000);
    // Instant push updates via Socket.IO (falls back to polling if unavailable).
    if (window.io) {
      try {
        var sock = io({ reconnection: true });
        sock.on('connect', function () { sock.emit('join_track', token); });
        sock.on('track_update', function (p) { if (p && p.token === token && p.current) applyView({ current: p.current, updatedAt: p.current.at, destination: null }); });
        sock.on('track_ended', function (p) { if (p && p.token === token) showOverlay('Sharing ended', 'The user has stopped sharing their live location.', false); });
      } catch (e) { /* ignore, polling covers it */ }
    }
  })();
