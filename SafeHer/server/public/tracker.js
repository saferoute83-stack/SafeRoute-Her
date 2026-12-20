(function () {
    // Token is the last path segment of /t/<token>
    var token = (location.pathname.split('/').filter(Boolean).pop() || '').trim();
    var map, marker, accCircle, haveFix = false, usingGoogle = false, gmap, gmarker, gcircle;
    var lastUpdate = 0, ended = false, pollTimer = null, staleTimer = null;

    var el = function (id) { return document.getElementById(id); };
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
      var stale = (Date.now() - lastUpdate) > 30000;
      el('statusDot').className = 'dot' + (stale ? ' stale' : '');
      el('statusText').textContent = stale ? 'WAITING…' : 'LIVE';
    }

    // ---- map rendering (Leaflet by default, Google Maps when key present) ----
    function initLeaflet() {
      map = L.map('map', { zoomControl: true, attributionControl: true }).setView([13.0827, 80.2707], 13);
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

    function initGoogle(key) {
      return new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key);
        s.async = true; s.defer = true;
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      }).then(function () {
        usingGoogle = true;
        gmap = new google.maps.Map(el('map'), { center: { lat: 13.0827, lng: 80.2707 }, zoom: 13, disableDefaultUI: false, mapTypeControl: false, streetViewControl: false });
      });
    }
    function renderGoogle(lat, lng, acc) {
      var pos = { lat: lat, lng: lng };
      if (!gmarker) gmarker = new google.maps.Marker({ position: pos, map: gmap, title: 'Live location' });
      else gmarker.setPosition(pos);
      if (acc) {
        if (!gcircle) gcircle = new google.maps.Circle({ center: pos, radius: acc, map: gmap, strokeColor: '#166534', strokeWeight: 1, fillColor: '#166534', fillOpacity: 0.12 });
        else { gcircle.setCenter(pos); gcircle.setRadius(acc); }
      }
      if (!haveFix) { gmap.setCenter(pos); gmap.setZoom(16); haveFix = true; } else { gmap.panTo(pos); }
    }

    function render(lat, lng, acc) { usingGoogle ? renderGoogle(lat, lng, acc) : renderLeaflet(lat, lng, acc); }

    // ---- data ----
    var owner = 'A SafeHer user';
    function applyView(v) {
      if (ended) return;
      el('subtitle').textContent = 'Sharing live location';
      if (v.ownerName) owner = v.ownerName;
      if (v.drill === true) el('practice').hidden = false;
      el('who').textContent = owner + ' is sharing their live location';
      if (v.destination && v.destination.name) { el('destWrap').style.display = ''; el('dest').textContent = v.destination.name; }
      if (v.current && typeof v.current.lat === 'number') {
        lastUpdate = v.updatedAt || Date.now();
        el('updated').textContent = fmtAgo(lastUpdate);
        el('accuracy').textContent = v.current.accuracy ? ('±' + Math.round(v.current.accuracy) + ' m') : '—';
        el('openMaps').href = 'https://www.google.com/maps/search/?api=1&query=' + v.current.lat + ',' + v.current.lng;
        render(v.current.lat, v.current.lng, v.current.accuracy);
      } else {
        el('who').textContent = owner + ' is sharing — waiting for first GPS fix…';
      }
      setStatus(true);
    }

    function poll() {
      if (ended) return;
      fetch('/api/share/' + encodeURIComponent(token), { headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
        .then(function (res) {
          if (res.status === 200 && res.body.success) { applyView(res.body); }
          else if (res.status === 410) { showOverlay('Sharing ended', (res.body.ownerName || 'The user') + ' has stopped sharing their live location, or the link expired.', false); }
          else if (res.status === 404) { showOverlay('Link not found', 'This tracking link is invalid or has expired.', true); }
        })
        .catch(function () { /* transient network error — keep polling */ });
    }

    // ---- boot ----
    if (!token || token === 'tracker.html') { showOverlay('Invalid link', 'No tracking token was provided.', true); return; }

    fetch('/api/maps-config').then(function (r) { return r.json(); }).catch(function () { return {}; })
      .then(function (cfg) {
        var start = (cfg && cfg.googleMapsKey) ? initGoogle(cfg.googleMapsKey).catch(function () { initLeaflet(); }) : Promise.resolve(initLeaflet());
        return start;
      })
      .then(function () {
        poll();
        pollTimer = setInterval(poll, 5000);
        staleTimer = setInterval(function () { el('updated').textContent = fmtAgo(lastUpdate); setStatus(); }, 5000);

        // Instant push updates via Socket.IO (falls back to polling if unavailable).
        if (window.io) {
          try {
            var sock = io({ reconnection: true });
            sock.on('connect', function () { sock.emit('join_track', token); });
            sock.on('track_update', function (p) { if (p && p.token === token && p.current) applyView({ current: p.current, updatedAt: Date.now(), destination: null }); });
            sock.on('track_ended', function (p) { if (p && p.token === token) showOverlay('Sharing ended', 'The user has stopped sharing their live location.', false); });
          } catch (e) { /* ignore, polling covers it */ }
        }
      });
  })();
