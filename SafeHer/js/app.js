// SafeHer Route Main Application Logic (JavaScript)

var SafeHerApp = {
  currentScreen: 'auth',
  isAuthenticated: false,
  pendingAuthEmail: '',
  pendingAuthType: 'login',
  currentHeading: 45,
  liveNavTimer: null,
  liveNavStep: 0,
  activeRoute: SafeHerData.routes[0],
  userPosition: [13.0878, 80.2785],
  currentAreaName: 'Central Chennai',
  gpsAccuracy: 18,
  gpsWatchId: null,
  isSimulatingGps: false,
  gpsInterval: null,
  gpsStep: 0,
  batteryLevel: 72,
  audioCtx: null,
  sosCountdownInterval: null,
  currentSirenOsc: null,
  voiceEnabled: true,
  activeAdminTab: 'users',
  activeFacilityCat: 'All',

  destinationPresets: [
    { name: 'Central Street Hub, Anna Nagar', coords: [13.0850, 80.2240], area: 'Anna Nagar' },
    { name: 'Tidel Park, Tharamani, Chennai', coords: [12.9892, 80.2483], area: 'OMR / Tharamani' },
    { name: 'Marina Beach Light House, Chennai', coords: [13.0382, 80.2785], area: 'Mylapore / Marina' },
    { name: 'Chennai Central Hub, Park Town', coords: [13.0827, 80.2757], area: 'Park Town / Central' },
    { name: 'Phoenix Marketcity, Velachery', coords: [12.9922, 80.2170], area: 'Velachery' },
    { name: 'Apollo Hospitals, Greams Road', coords: [13.0604, 80.2505], area: 'Thousand Lights' },
    { name: 'Chennai International Airport (MAA)', coords: [12.9863, 80.1648], area: 'Meenambakkam' },
    { name: 'Anna Nagar Tower Park', coords: [13.0878, 80.2134], area: 'Anna Nagar' },
    { name: 'Besant Nagar Beach (Elliot\'s Beach)', coords: [12.9996, 80.2715], area: 'Besant Nagar' },
    { name: 'Guindy National Park & IIT Madras', coords: [13.0067, 80.2206], area: 'Guindy' },
    { name: 'Express Avenue Mall, Royapettah', coords: [13.0588, 80.2642], area: 'Royapettah' },
    { name: 'T. Nagar (Pondy Bazaar & Ranganathan St)', coords: [13.0418, 80.2341], area: 'T. Nagar' },
    { name: 'Velachery MRTS & Grand Square Mall', coords: [12.9780, 80.2195], area: 'Velachery' },
    { name: 'OMR IT Corridor, Sholinganallur', coords: [12.8996, 80.2279], area: 'Sholinganallur' },
    { name: 'Thiruvanmiyur Beach & RTO', coords: [12.9830, 80.2594], area: 'Thiruvanmiyur' },
    { name: 'Mylapore Kapaleeshwarar Temple', coords: [13.0334, 80.2699], area: 'Mylapore' },
    { name: 'Egmore Railway Station & Museum', coords: [13.0782, 80.2607], area: 'Egmore' },
    { name: 'Koyambedu CMBT Bus Terminus', coords: [13.0673, 80.2057], area: 'Koyambedu' },
    { name: 'Kilpauk Medical College Hospital', coords: [13.0805, 80.2435], area: 'Kilpauk' },
    { name: 'Tambaram Railway Station & Bus Stand', coords: [12.9249, 80.1275], area: 'Tambaram' },
    { name: 'Porur DLF Cybercity IT Park', coords: [13.0315, 80.1582], area: 'Porur' },
    { name: 'Vadapalani Murugan Temple & Forum Mall', coords: [13.0524, 80.2121], area: 'Vadapalani' },
    { name: 'Nungambakkam High Road & Loyola', coords: [13.0626, 80.2415], area: 'Nungambakkam' },
    { name: 'Adyar Circle & Gandhi Mandapam', coords: [13.0064, 80.2575], area: 'Adyar' },
    { name: 'Alwarpet & TTK Road Junction', coords: [13.0350, 80.2520], area: 'Alwarpet' },
    { name: 'Triplicane & Chepauk Stadium', coords: [13.0628, 80.2793], area: 'Chepauk' },
    { name: 'Broadway Bus Stand & Parrys Corner', coords: [13.0891, 80.2882], area: 'George Town' },
    { name: 'Chetpet Eco Park & Railway Station', coords: [13.0719, 80.2410], area: 'Chetpet' },
    { name: 'Chromepet & MIT Campus', coords: [12.9516, 80.1462], area: 'Chromepet' },
    { name: 'Medavakkam Junction', coords: [12.9185, 80.1925], area: 'Medavakkam' },
    { name: 'Siruseri SIPCOT IT Park', coords: [12.8285, 80.2185], area: 'Siruseri' },
    { name: 'Saidapet Court & Metro Station', coords: [13.0213, 80.2231], area: 'Saidapet' },
    { name: 'Anna Salai (Mount Road), Thousand Lights', coords: [13.0592, 80.2558], area: 'Anna Salai' },
    { name: 'Perambur Railway Station & Spectrum Mall', coords: [13.1102, 80.2439], area: 'Perambur' },
    { name: 'Mogappair East & West Bus Depots', coords: [13.0837, 80.1772], area: 'Mogappair' },
    { name: 'Ambattur Industrial Estate', coords: [13.0984, 80.1623], area: 'Ambattur' },
    { name: 'Avadi Railway Station & Market', coords: [13.1147, 80.1008], area: 'Avadi' },
    { name: 'Poonamallee Bus Terminus', coords: [13.0489, 80.0933], area: 'Poonamallee' },
    { name: 'Pallavaram Railway Station & Market', coords: [12.9675, 80.1491], area: 'Pallavaram' },
    { name: 'ECR Kovalam Beach & Surf School', coords: [12.8540, 80.2443], area: 'ECR' }
  ],

  searchedDestination: {
    name: 'Central Street Hub, Anna Nagar',
    coords: [13.0850, 80.2240],
    area: 'Anna Nagar'
  },

  // Map instances
  maps: {
    home: null,
    preview: null,
    nav: null,
    recipient: null,
    facilities: null
  },
  destinationMarkers: {
    home: null,
    preview: null,
    nav: null,
    recipient: null
  },
  homeUserMarker: null,
  homeAccuracyCircle: null,
  previewUserMarker: null,
  navUserMarker: null,
  navAccuracyCircle: null,
  recipientUserMarker: null,
  facilitiesUserMarker: null,
  facilitiesAccuracyCircle: null,

  async init() {
    if (window.google && window.google.maps) {
      SafeHerMap.setProvider('google');
      const statusPill = document.getElementById('maps-status-pill');
      if (statusPill) {
        statusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></span><span id="maps-status-text">🗺️ Google Maps Active</span>';
      }
    }
    this.setupEventListeners();
    this.setupAuthGateListeners();
    // Fast real-world location baseline or saved user preference
    const savedCustomLoc = localStorage.getItem('safeher_user_custom_location');
    if (savedCustomLoc) {
      try {
        const parsed = JSON.parse(savedCustomLoc);
        if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
          this.userPosition = [parsed.lat, parsed.lng];
          this.currentAreaName = parsed.address || this.currentAreaName;
          this.updateUserLiveGps(parsed.lat, parsed.lng, parsed.accuracy || 18, false);
        }
      } catch (e) {}
    } else {
      fetch('/api/location/current')
        .then(r => r.json())
        .then(d => {
          if (d && d.lat && d.lng && !localStorage.getItem('safeher_user_custom_location')) {
            this.currentAreaName = d.address || d.city || this.currentAreaName;
            this.updateUserLiveGps(d.lat, d.lng, d.accuracy || 30, false);
          }
        })
        .catch(() => {});
    }
    this.startLiveGpsTracking();
    if (typeof SafeHerData.initSupabase === 'function') {
      SafeHerData.initSupabase();
    }

    // Check stored user session (The web app opens after login)
    const stored = SafeHerData.getStoredSession();
    if (stored) {
      this.isAuthenticated = true;
      this.updateHeaderAuthUI(stored);
      this.showScreen('home');
    } else {
      this.isAuthenticated = false;
      this.updateHeaderAuthUI(null);
      this.showScreen('auth');
    }

    this.checkResendConfig();
    this.renderAlerts('All');
    this.renderFacilities('All');
    this.renderContacts();
    this.renderProfile();
    this.renderAdminDashboard();

    if (typeof SafeHerData.syncWithBackend === 'function') {
      await SafeHerData.syncWithBackend();
      this.renderAlerts('All');
      this.renderFacilities('All');
      this.renderContacts();
      this.renderProfile();
      this.renderAdminDashboard();
    }
  },

  updateHeaderAuthUI(user) {
    const label = document.getElementById('header-user-label');
    const logoutBtn = document.getElementById('btn-header-logout');
    const headerAvatar = document.getElementById('header-user-avatar');
    const headerIcon = document.getElementById('header-user-icon');
    if (user) {
      if (label) label.innerText = user.name || user.full_name || 'User';
      const av = user.avatar || user.avatar_url || (SafeHerData && SafeHerData.profile ? SafeHerData.profile.avatar : null);
      if (headerAvatar && av) {
        headerAvatar.src = av;
        headerAvatar.classList.remove('hidden');
        if (headerIcon) headerIcon.classList.add('hidden');
      }
      if (logoutBtn) {
        logoutBtn.classList.remove('hidden');
        logoutBtn.classList.add('flex');
      }
    } else {
      if (label) label.innerText = 'Sign In';
      if (headerAvatar) headerAvatar.classList.add('hidden');
      if (headerIcon) headerIcon.classList.remove('hidden');
      if (logoutBtn) {
        logoutBtn.classList.add('hidden');
        logoutBtn.classList.remove('flex');
      }
    }
  },

  onGoogleMapsReady() {
    console.log('[SafeHerApp] Google Maps Platform ready. Re-initializing active maps.');
    const statusPill = document.getElementById('maps-status-pill');
    if (statusPill) {
      statusPill.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"></span><span id="maps-status-text">🗺️ Google Maps Active</span>';
    }
    this.maps = {};
    if (this.currentScreen) {
      this.initScreenMap(this.currentScreen);
    }
  },

  refreshActiveMap() {
    if (this.currentScreen) {
      this.maps[this.currentScreen] = null;
      this.initScreenMap(this.currentScreen);
    }
  },

  showScreen(screenId) {
    // Authentication Guard: Web app opens only after login
    if (!this.isAuthenticated && screenId !== 'auth') {
      this.showToast('🔒 Please enter your email token to access SafeHer Route.');
      screenId = 'auth';
    }

    this.currentScreen = screenId;

    // Hide all screens
    document.querySelectorAll('.screen-panel').forEach(panel => {
      panel.classList.remove('active');
    });

    // Show selected screen
    const target = document.getElementById(`screen-${screenId}`);
    if (target) {
      target.classList.add('active');
    }

    // Update navbar active state
    document.querySelectorAll('[data-nav-target]').forEach(btn => {
      const targetScreen = btn.getAttribute('data-nav-target');
      if (targetScreen === screenId) {
        btn.classList.add('text-brand-700', 'font-semibold');
        btn.classList.remove('text-slate-600');
      } else {
        btn.classList.remove('text-brand-700', 'font-semibold');
        btn.classList.add('text-slate-600');
      }
    });

    // Update bottom simulation bar active state
    document.querySelectorAll('[data-sim-screen]').forEach(btn => {
      const simScreen = btn.getAttribute('data-sim-screen');
      if (simScreen === screenId) {
        btn.classList.add('bg-emerald-500', 'text-slate-950', 'font-bold');
        btn.classList.remove('bg-slate-800', 'text-slate-300');
      } else {
        btn.classList.remove('bg-emerald-500', 'text-slate-950', 'font-bold');
        btn.classList.add('bg-slate-800', 'text-slate-300');
      }
    });

    if (screenId === 'admin') {
      this.renderAdminDashboard();
    }
    if (screenId === 'profile') {
      this.renderProfile();
    }
    if (screenId === 'sos') {
      this.renderContacts();
    }
    if (screenId === 'routes') {
      const previewBadge = document.querySelector('#routes-preview-container span.text-brand-700');
      if (previewBadge && this.activeRoute) {
        previewBadge.innerText = `${this.activeRoute.name} (${this.activeRoute.distance}) • Score: ${this.activeRoute.score}/100`;
      }
    }

    // Initialize or refresh map for this screen
    setTimeout(() => {
      this.initScreenMap(screenId);
    }, 100);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  initScreenMap(screenId) {
    const dest = this.searchedDestination || { name: 'Central Street Hub, Anna Nagar', coords: [13.0850, 80.2240] };

    if (screenId === 'home') {
      if (!this.maps.home) {
        this.maps.home = SafeHerMap.createMap('home-leaflet-map', this.userPosition, 15);
        if (this.maps.home) {
          this.homeUserMarker = SafeHerMap.createUserMarker(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.home);
          if (this.homeUserMarker && this.homeUserMarker.dragging) {
            this.homeUserMarker.dragging.enable();
            this.homeUserMarker.on('dragend', (e) => {
              const p = e.target.getLatLng();
              this.updateUserLiveGps(p.lat, p.lng, 15, true);
              this.showToast(`📍 Location moved to [${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}]`);
            });
          }
          this.maps.home.on('click', (e) => {
            this.updateUserLiveGps(e.latlng.lat, e.latlng.lng, 15, true);
            this.showToast(`📍 Location pin set to: ${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`);
          });
          this.homeAccuracyCircle = SafeHerMap.createAccuracyCircle(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.home);
          if (dest && dest.coords) {
            this.destinationMarkers.home = SafeHerMap.createDestinationMarker(dest.coords[0], dest.coords[1], dest.name).addTo(this.maps.home);
          }
          SafeHerData.facilities.forEach(f => {
            SafeHerMap.createFacilityMarker(f).addTo(this.maps.home);
          });
          SafeHerMap.drawSupportZones(this.maps.home, SafeHerData.supportZones);
        }
      }
      if (this.maps.home) {
        this.updateUserLiveGps(this.userPosition[0], this.userPosition[1], this.gpsAccuracy, false);
        setTimeout(() => this.maps.home.invalidateSize(), 50);
        setTimeout(() => this.maps.home.invalidateSize(), 200);
      }
    } else if (screenId === 'routes') {
      const previewContainer = document.getElementById('routes-preview-map');
      if (previewContainer) {
        if (!this.maps.preview) {
          this.maps.preview = SafeHerMap.createMap('routes-preview-map', this.activeRoute.waypoints[0], 14);
          if (this.maps.preview) {
            this.previewUserMarker = SafeHerMap.createUserMarker(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.preview);
            this.destinationMarkers.preview = SafeHerMap.createDestinationMarker(dest.coords[0], dest.coords[1], dest.name).addTo(this.maps.preview);
            SafeHerMap.drawSupportZones(this.maps.preview, SafeHerData.supportZones);
          }
        }
        if (this.maps.preview) {
          this.selectRoute(this.activeRoute ? this.activeRoute.id : 'r1', false);
          this.updateUserLiveGps(this.userPosition[0], this.userPosition[1], this.gpsAccuracy, false);
          setTimeout(() => this.maps.preview.invalidateSize(), 50);
          setTimeout(() => this.maps.preview.invalidateSize(), 200);
        }
      }
    } else if (screenId === 'navigation') {
      if (!this.maps.nav) {
        this.maps.nav = SafeHerMap.createMap('nav-leaflet-map', this.userPosition, 16);
        if (this.maps.nav) {
          this.navUserMarker = SafeHerMap.createUserMarker(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.nav);
          this.navAccuracyCircle = SafeHerMap.createAccuracyCircle(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.nav);
          this.destinationMarkers.nav = SafeHerMap.createDestinationMarker(dest.coords[0], dest.coords[1], dest.name).addTo(this.maps.nav);
          SafeHerData.facilities.slice(0, 5).forEach(f => {
            SafeHerMap.createFacilityMarker(f).addTo(this.maps.nav);
          });
          SafeHerMap.drawSupportZones(this.maps.nav, SafeHerData.supportZones);
        }
      }
      if (this.maps.nav) {
        this.updateNavigationHUD();
        SafeHerMap.drawRoute(this.maps.nav, this.activeRoute.waypoints, this.activeRoute.color, this.activeRoute.glowColor);
        this.updateUserLiveGps(this.userPosition[0], this.userPosition[1], this.gpsAccuracy, false);
        setTimeout(() => this.maps.nav.invalidateSize(), 50);
        setTimeout(() => this.maps.nav.invalidateSize(), 200);
      }
    } else if (screenId === 'recipient1' || screenId === 'recipient2') {
      if (!this.maps.recipient) {
        this.maps.recipient = SafeHerMap.createMap('recipient-leaflet-map', this.userPosition, 15);
        if (this.maps.recipient) {
          this.recipientUserMarker = SafeHerMap.createUserMarker(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.recipient);
          this.destinationMarkers.recipient = SafeHerMap.createDestinationMarker(dest.coords[0], dest.coords[1], `Priya's Destination: ${dest.name}`).addTo(this.maps.recipient);
        }
      }
      if (this.maps.recipient) {
        SafeHerMap.drawRoute(this.maps.recipient, this.activeRoute.waypoints, this.activeRoute.color, this.activeRoute.glowColor);
        this.updateUserLiveGps(this.userPosition[0], this.userPosition[1], this.gpsAccuracy, false);
        setTimeout(() => this.maps.recipient.invalidateSize(), 50);
        setTimeout(() => this.maps.recipient.invalidateSize(), 200);
      }
    } else if (screenId === 'facilities') {
      if (!this.maps.facilities) {
        this.maps.facilities = SafeHerMap.createMap('facilities-leaflet-map', this.userPosition, 15);
        if (this.maps.facilities) {
          this.facilitiesUserMarker = SafeHerMap.createUserMarker(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.facilities);
          this.facilitiesAccuracyCircle = SafeHerMap.createAccuracyCircle(this.userPosition[0], this.userPosition[1], this.gpsAccuracy).addTo(this.maps.facilities);
          this.facilityLayerGroup = SafeHerMap.createLayerGroup(this.maps.facilities);
          this.refreshFacilityMarkers(this.activeFacilityCat || 'All');
          SafeHerMap.drawSupportZones(this.maps.facilities, SafeHerData.supportZones);
        }
      }
      if (this.maps.facilities) {
        this.identifyNearbyFacilitiesForGps(this.userPosition[0], this.userPosition[1]);
        this.updateUserLiveGps(this.userPosition[0], this.userPosition[1], this.gpsAccuracy, false);
        setTimeout(() => this.maps.facilities.invalidateSize(), 50);
        setTimeout(() => this.maps.facilities.invalidateSize(), 200);
      }
    }
  },

  calculateDistanceKm(lat1, lon1, lat2, lon2) {
    if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 1.0;
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(1));
  },

  matchFacilityCategory(facCat, targetCat) {
    if (!targetCat || targetCat === 'All') return true;
    const cleanTarget = String(targetCat).replace(/[^\w\s]/g, '').trim().toLowerCase();
    const cleanFac = String(facCat || '').replace(/[^\w\s]/g, '').trim().toLowerCase();
    if (cleanTarget === 'all' || !cleanTarget) return true;
    if (cleanFac === cleanTarget) return true;
    const singTarget = cleanTarget.replace(/s$/, '');
    const singFac = cleanFac.replace(/s$/, '');
    if (singFac === singTarget) return true;
    return cleanFac.includes(singTarget) || cleanTarget.includes(singFac);
  },

  async identifyNearbyFacilitiesForGps(lat, lng, force = false) {
    if (lat == null || lng == null) return;

    let area = 'Anna Nagar, Chennai';
    const distFromAnnaNagar = this.calculateDistanceKm(lat, lng, 13.0848, 80.2140);
    if (distFromAnnaNagar < 3) {
      area = 'Anna Nagar East, Chennai';
    } else if (distFromAnnaNagar < 10) {
      area = 'Central Chennai';
    } else {
      area = 'Chennai Metropolitan Area';
    }

    const label = document.getElementById('facilities-gps-anchor-label');
    if (label) {
      label.innerText = `Live GPS Location: ${area} (${Number(lat).toFixed(4)}°, ${Number(lng).toFixed(4)}°)`;
    }

    // Anchor the 14 verified Chennai facilities with dynamic distance calculation from user live coordinates
    SafeHerData.locateFacilitiesForGps(lat, lng);
    this.refreshFacilityMarkers(this.activeFacilityCat || 'All');
    const searchInput = document.getElementById('input-facility-search');
    this.renderFacilities(this.activeFacilityCat || 'All', searchInput ? searchInput.value : '');
  },

  refreshFacilityMarkers(category = 'All') {
    if (!this.facilityLayerGroup) return;
    this.facilityLayerGroup.clearLayers();
    const items = (category === 'All' || !category)
      ? SafeHerData.facilities
      : SafeHerData.facilities.filter(f => this.matchFacilityCategory(f.category, category));
    items.forEach(f => {
      const marker = SafeHerMap.createFacilityMarker(f);
      this.facilityLayerGroup.addLayer(marker);
    });
  },

  speakInstruction(text) {
    if (!this.voiceEnabled) return;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.05;
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {}
  },

  startLiveGpsTracking() {
    let positionLocked = false;

    const onGpsSuccess = (pos, tag) => {
      positionLocked = true;
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy || 15);
      console.log(`[SafeHer Live GPS - ${tag}] ${lat}, ${lng} (±${acc}m)`);
      this.updateUserLiveGps(lat, lng, acc, true);
    };

    const tryClientIpFallback = async () => {
      try {
        const res = await fetch('https://ipwho.is/');
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.latitude && data.longitude) {
            console.log('[SafeHer GPS - Client IP Triangulation]', data.latitude, data.longitude);
            this.updateUserLiveGps(data.latitude, data.longitude, 25, true);
            return true;
          }
        }
      } catch (e) {}

      try {
        const bdcRes = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client');
        if (bdcRes.ok) {
          const data = await bdcRes.json();
          if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
            console.log('[SafeHer GPS - BigDataCloud Triangulation]', data.latitude, data.longitude);
            this.updateUserLiveGps(data.latitude, data.longitude, 30, true);
            return true;
          }
        }
      } catch (e) {}

      try {
        const r = await fetch('/api/location/current');
        if (r.ok) {
          const d = await r.json();
          if (d && d.lat && d.lng) {
            this.updateUserLiveGps(d.lat, d.lng, d.accuracy || 30, true);
            return true;
          }
        }
      } catch (e) {}

      return false;
    };

    if (navigator.geolocation) {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then((status) => {
          if (status.state === 'denied') {
            console.warn('[SafeHer GPS] Geolocation permission blocked in browser.');
            tryClientIpFallback();
          }
        }).catch(() => {});
      }

      // 1. Fast Wi-Fi / cellular positioning fix (immediate)
      navigator.geolocation.getCurrentPosition(
        (pos) => onGpsSuccess(pos, 'Fast Network Fix'),
        () => {},
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );

      // 2. High-accuracy hardware GPS positioning fix
      navigator.geolocation.getCurrentPosition(
        (pos) => onGpsSuccess(pos, 'High-Accuracy Sensor Fix'),
        async (err) => {
          console.warn('[SafeHer GPS Warning]', err.message);
          if (!positionLocked) {
            await tryClientIpFallback();
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );

      // 3. Continuous watchPosition for live real-time movement tracking
      if (this.gpsWatchId) navigator.geolocation.clearWatch(this.gpsWatchId);
      this.gpsWatchId = navigator.geolocation.watchPosition(
        (pos) => onGpsSuccess(pos, 'Continuous Watch'),
        (err) => console.warn('[SafeHer GPS Watch]', err),
        { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
      );
    } else {
      tryClientIpFallback();
    }
  },

  updateUserLiveGps(lat, lng, accuracy = 20, shouldCenter = false, heading = null) {
    this.userPosition = [lat, lng];
    this.gpsAccuracy = accuracy;
    if (heading !== null && heading !== undefined) {
      this.currentHeading = heading;
    }

    // Update GPS telemetry displays
    const coordsDisplay = document.getElementById('gps-coords-display');
    if (coordsDisplay) {
      coordsDisplay.innerText = `${Number(lat).toFixed(5)}° N, ${Number(lng).toFixed(5)}° E (±${Math.round(accuracy)}m) • ${Math.round(this.currentHeading || 45)}°`;
    }

    const origInput = document.getElementById('input-origin');
    if (origInput && (origInput.value === 'Current Location' || origInput.value.startsWith('GPS:') || origInput.value.startsWith('Current Location ('))) {
      origInput.value = `Current Location (${this.currentAreaName || `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`})`;
    }

    // Dynamic Google Maps Geocoding to resolve neighborhood/city for live GPS display
    if (!this.lastGeocodedCoords || this.calculateDistanceKm(this.lastGeocodedCoords[0], this.lastGeocodedCoords[1], lat, lng) > 0.05) {
      this.lastGeocodedCoords = [lat, lng];
      if (typeof window !== 'undefined') {
        const applyAddress = (fullLabel) => {
          if (!fullLabel) return;
          this.currentAreaName = fullLabel;
          if (origInput && origInput.value.startsWith('Current Location')) {
            origInput.value = `Current Location (${fullLabel})`;
          }
          const label = document.getElementById('facilities-gps-anchor-label');
          if (label) {
            label.innerText = `Live GPS Location: ${fullLabel} (${Number(lat).toFixed(4)}°, ${Number(lng).toFixed(4)}°)`;
          }
        };

        let resolved = false;
        if (window.google && window.google.maps && window.google.maps.Geocoder) {
          try {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat, lng } }, (results, status) => {
              if (status === 'OK' && results && results[0]) {
                const comp = results[0].address_components;
                const sublocality = comp.find(c => c.types.includes('sublocality') || c.types.includes('neighborhood'))?.long_name;
                const locality = comp.find(c => c.types.includes('locality'))?.long_name;
                const city = locality || comp.find(c => c.types.includes('administrative_area_level_2'))?.long_name;
                const full = sublocality && city ? `${sublocality}, ${city}` : sublocality || city || results[0].formatted_address;
                resolved = true;
                applyAddress(full);
              }
            });
          } catch (e) {}
        }

        // High-speed client reverse geocoding via BigDataCloud
        fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`)
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (data && !resolved) {
              const sub = data.localityInfo?.administrative?.find(a => a.adminLevel >= 8)?.name;
              const locality = data.locality || data.city;
              const state = data.principalSubdivision;
              const label = sub && locality ? `${sub}, ${locality}` : locality && state ? `${locality}, ${state}` : locality || state;
              if (label) applyAddress(label);
            }
          })
          .catch(() => {});
      }
    }

    // 1. Home map update
    if (this.maps.home) {
      if (!this.homeUserMarker) {
        this.homeUserMarker = SafeHerMap.createUserMarker(lat, lng, accuracy, this.currentHeading).addTo(this.maps.home);
      }
      if (!this.homeAccuracyCircle) {
        this.homeAccuracyCircle = SafeHerMap.createAccuracyCircle(lat, lng, accuracy).addTo(this.maps.home);
      }
      SafeHerMap.updateUserMarker(this.homeUserMarker, this.homeAccuracyCircle, lat, lng, accuracy, this.currentHeading);
      if (shouldCenter && this.currentScreen === 'home') {
        this.maps.home.setView([lat, lng], 16, { animate: true });
      }
    }

    // 2. Preview map update
    if (this.maps.preview) {
      if (!this.previewUserMarker) {
        this.previewUserMarker = SafeHerMap.createUserMarker(lat, lng, accuracy, this.currentHeading).addTo(this.maps.preview);
      } else {
        SafeHerMap.updateUserMarker(this.previewUserMarker, null, lat, lng, accuracy, this.currentHeading);
      }
      if (shouldCenter && this.currentScreen === 'routes') {
        this.maps.preview.setView([lat, lng], 15, { animate: true });
      }
    }

    // 3. Navigation map update
    if (this.maps.nav) {
      if (!this.navUserMarker) {
        this.navUserMarker = SafeHerMap.createUserMarker(lat, lng, accuracy, this.currentHeading).addTo(this.maps.nav);
      }
      if (!this.navAccuracyCircle) {
        this.navAccuracyCircle = SafeHerMap.createAccuracyCircle(lat, lng, accuracy).addTo(this.maps.nav);
      }
      SafeHerMap.updateUserMarker(this.navUserMarker, this.navAccuracyCircle, lat, lng, accuracy, this.currentHeading);
      if (shouldCenter && this.currentScreen === 'navigation') {
        this.maps.nav.setView([lat, lng], 16, { animate: true });
      }
    }

    // 4. Recipient map update
    if (this.maps.recipient) {
      if (!this.recipientUserMarker) {
        this.recipientUserMarker = SafeHerMap.createUserMarker(lat, lng, accuracy, this.currentHeading).addTo(this.maps.recipient);
      } else {
        SafeHerMap.updateUserMarker(this.recipientUserMarker, null, lat, lng, accuracy, this.currentHeading);
      }
      if (shouldCenter && (this.currentScreen === 'recipient1' || this.currentScreen === 'recipient2')) {
        this.maps.recipient.setView([lat, lng], 15, { animate: true });
      }
    }

    // Dynamic GPS Facilities Locator: locate and place facilities whenever user GPS coordinates move > 100m or on initial fix
    if (!this.lastFacilitiesGpsCoords || this.calculateDistanceKm(this.lastFacilitiesGpsCoords[0], this.lastFacilitiesGpsCoords[1], lat, lng) > 0.1) {
      this.lastFacilitiesGpsCoords = [lat, lng];
      this.identifyNearbyFacilitiesForGps(lat, lng);
    }

    // 5. Facilities map update
    if (this.maps.facilities) {
      if (!this.facilitiesUserMarker) {
        this.facilitiesUserMarker = SafeHerMap.createUserMarker(lat, lng, accuracy, this.currentHeading).addTo(this.maps.facilities);
      }
      if (!this.facilitiesAccuracyCircle) {
        this.facilitiesAccuracyCircle = SafeHerMap.createAccuracyCircle(lat, lng, accuracy).addTo(this.maps.facilities);
      }
      SafeHerMap.updateUserMarker(this.facilitiesUserMarker, this.facilitiesAccuracyCircle, lat, lng, accuracy, this.currentHeading);
      if (shouldCenter && this.currentScreen === 'facilities') {
        this.maps.facilities.setView([lat, lng], 15, { animate: true });
      }
      if (this.currentScreen === 'facilities') {
        const searchInput = document.getElementById('input-facility-search');
        this.renderFacilities(this.activeFacilityCat || 'All', searchInput ? searchInput.value : '');
        if (this.activeFacilityRouteId) {
          const activeFac = SafeHerData.facilities.find(f => f.id === this.activeFacilityRouteId);
          if (activeFac) {
            const waypoints = this.generateRoadNetworkWaypoints([lat, lng], [activeFac.lat, activeFac.lng], 'safe');
            SafeHerMap.drawRoute(this.maps.facilities, waypoints, '#059669', '#6ee7b7');
          }
        }
      }
    }
  },

  detectGpsLocation() {
    this.showToast('🛰️ Requesting live high-accuracy GPS fix from browser/device...');
    const handlePos = (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy || 15);
      this.updateUserLiveGps(lat, lng, acc, true);
      this.showToast(`🎯 Live GPS locked (±${acc}m accuracy)`);
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        handlePos,
        (err) => {
          const saved = localStorage.getItem('safeher_user_custom_location');
          if (saved) {
            try {
              const p = JSON.parse(saved);
              this.updateUserLiveGps(p.lat, p.lng, 15, true);
              this.showToast('📍 Centered to your saved location');
              return;
            } catch(e) {}
          }
          this.updateUserLiveGps(13.0850, 80.2240, 20, true);
          this.showToast('⚠️ Location: ' + err.message + '. Tap map or search to adjust.');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      const saved = localStorage.getItem('safeher_user_custom_location');
      if (saved) {
        try {
          const p = JSON.parse(saved);
          this.updateUserLiveGps(p.lat, p.lng, 15, true);
          return;
        } catch(e) {}
      }
      this.updateUserLiveGps(13.0850, 80.2240, 20, true);
      this.showToast('📍 Centered to location. Tap map to adjust.');
    }
  },

  setupEventListeners() {
    // Nav links
    document.querySelectorAll('[data-nav-target]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const target = btn.getAttribute('data-nav-target');
        this.showScreen(target);
      });
    });

    // Bottom simulation bar pills
    document.querySelectorAll('[data-sim-screen]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-sim-screen');
        this.showScreen(target);
      });
    });

    // GPS Detect Button in Header
    const gpsHeaderBtn = document.getElementById('btn-header-gps');
    if (gpsHeaderBtn) {
      gpsHeaderBtn.addEventListener('click', () => {
        this.detectGpsLocation();
      });
    }

    // Map Layer Switcher: Home Map
    const homeLayerSelect = document.getElementById('select-home-map-layer');
    if (homeLayerSelect) {
      homeLayerSelect.addEventListener('change', (e) => {
        if (this.maps.home) {
          SafeHerMap.setMapType(this.maps.home, e.target.value);
        }
      });
    }

    const homeTrafficBtn = document.getElementById('btn-toggle-traffic');
    if (homeTrafficBtn) {
      homeTrafficBtn.addEventListener('click', () => {
        if (this.maps.home) {
          const active = SafeHerMap.toggleTraffic(this.maps.home);
          homeTrafficBtn.classList.toggle('bg-emerald-100', active);
          homeTrafficBtn.classList.toggle('text-emerald-800', active);
          homeTrafficBtn.classList.toggle('border-emerald-300', active);
        }
      });
    }

    const homeRecenterBtn = document.getElementById('btn-recenter-home');
    if (homeRecenterBtn) {
      homeRecenterBtn.addEventListener('click', () => {
        this.detectGpsLocation();
      });
    }

    const previewRecenterBtn = document.getElementById('btn-preview-recenter');
    if (previewRecenterBtn) {
      previewRecenterBtn.addEventListener('click', () => {
        this.detectGpsLocation();
      });
    }

    // Map Layer Switcher: Navigation Map
    const navLayerSelect = document.getElementById('select-nav-map-layer');
    if (navLayerSelect) {
      navLayerSelect.addEventListener('change', (e) => {
        if (this.maps.nav) {
          SafeHerMap.setMapType(this.maps.nav, e.target.value);
        }
      });
    }

    const navRecenterBtn = document.getElementById('btn-nav-recenter');
    if (navRecenterBtn) {
      navRecenterBtn.addEventListener('click', () => {
        this.detectGpsLocation();
      });
    }

    const facRecenterBtn = document.getElementById('btn-facilities-recenter');
    if (facRecenterBtn) {
      facRecenterBtn.addEventListener('click', () => {
        this.detectGpsLocation();
        this.identifyNearbyFacilitiesForGps(this.userPosition[0], this.userPosition[1], true);
      });
    }

    const facRefreshGpsBtn = document.getElementById('btn-facilities-refresh-gps');
    if (facRefreshGpsBtn) {
      facRefreshGpsBtn.addEventListener('click', () => {
        this.detectGpsLocation();
        this.identifyNearbyFacilitiesForGps(this.userPosition[0], this.userPosition[1], true);
        this.showToast('📍 Re-scanning nearby emergency & transit places at your live GPS location...');
      });
    }

    // Map Layer Switcher: Recipient Map
    const recLayerSelect = document.getElementById('select-rec-map-layer');
    if (recLayerSelect) {
      recLayerSelect.addEventListener('change', (e) => {
        if (this.maps.recipient) {
          SafeHerMap.setMapType(this.maps.recipient, e.target.value);
        }
      });
    }

    const recRecenterBtn = document.getElementById('btn-rec-recenter');
    if (recRecenterBtn) {
      recRecenterBtn.addEventListener('click', () => {
        this.detectGpsLocation();
      });
    }

    // Route Preview Selection Click
    document.querySelectorAll('[data-preview-route]').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('button') || e.target.closest('a')) return;
        const routeId = card.getAttribute('data-preview-route');
        this.selectRoute(routeId, false);
      });
    });

    // Facility Inspection / Filter Buttons on Route Cards
    document.querySelectorAll('[data-inspect-fac]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const routeId = btn.getAttribute('data-route-id') || (btn.closest('[data-preview-route]') ? btn.closest('[data-preview-route]').getAttribute('data-preview-route') : 'r1');
        const cat = btn.getAttribute('data-inspect-fac');
        this.selectRoute(routeId, false);
        this.renderRouteCheckpoints(this.activeRoute, cat);
        this.showToast(`🔍 Filtered ${cat} facilities on ${this.activeRoute.name}`);
        const panel = document.getElementById('route-checkpoints-panel');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    // Home Map: Permission banner
    const allowBtn = document.getElementById('btn-allow-location');
    const notNowBtn = document.getElementById('btn-not-now-location');
    const banner = document.getElementById('location-permission-banner');

    if (allowBtn) {
      allowBtn.addEventListener('click', () => {
        this.detectGpsLocation();
        if (banner) banner.style.display = 'none';
        if (this.maps.home) {
          setTimeout(() => this.maps.home.invalidateSize(), 100);
          setTimeout(() => this.maps.home.invalidateSize(), 400);
        }
      });
    }

    if (notNowBtn && banner) {
      notNowBtn.addEventListener('click', () => {
        banner.style.display = 'none';
        if (this.maps.home) {
          setTimeout(() => this.maps.home.invalidateSize(), 100);
          setTimeout(() => this.maps.home.invalidateSize(), 400);
        }
      });
    }

    // Home Map: Swap Origin & Destination
    const swapBtn = document.getElementById('btn-swap-locations');
    if (swapBtn) {
      swapBtn.addEventListener('click', () => {
        const origInput = document.getElementById('input-origin');
        const destInput = document.getElementById('input-destination');
        const temp = origInput.value;
        origInput.value = destInput.value;
        destInput.value = temp;
      });
    }

    const origInput = document.getElementById('input-origin');
    if (origInput) {
      origInput.addEventListener('change', () => {
        const val = origInput.value.trim();
        if (val && !val.startsWith('Current Location')) {
          const match = this.destinationPresets.find(p => p.name.toLowerCase().includes(val.toLowerCase()) || val.toLowerCase().includes(p.name.toLowerCase()) || p.area.toLowerCase().includes(val.toLowerCase()));
          if (match) {
            this.currentAreaName = match.name;
            this.updateUserLiveGps(match.coords[0], match.coords[1], 15, true);
            this.showToast(`📍 Location set to ${match.name}`);
          }
        }
      });
    }

    // Quick Locality Buttons on Home Map
    document.querySelectorAll('.home-quick-loc-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const lat = parseFloat(btn.getAttribute('data-lat'));
        const lng = parseFloat(btn.getAttribute('data-lng'));
        const name = btn.getAttribute('data-name');
        this.currentAreaName = name;
        this.updateUserLiveGps(lat, lng, 15, true);
        this.showToast(`📍 Location moved to ${name}`);
        const label = document.getElementById('home-current-loc-label');
        if (label) label.innerText = name;
      });
    });

    const fixLocBtn = document.getElementById('btn-home-fix-location');
    if (fixLocBtn) {
      fixLocBtn.addEventListener('click', () => {
        const areaName = prompt('Enter your current city or neighborhood (e.g. Adyar, Anna Nagar, Velachery, Coimbatore):');
        if (areaName && areaName.trim()) {
          const match = this.destinationPresets.find(p => p.name.toLowerCase().includes(areaName.toLowerCase()) || areaName.toLowerCase().includes(p.name.toLowerCase()) || p.area.toLowerCase().includes(areaName.toLowerCase()));
          if (match) {
            this.currentAreaName = match.name;
            this.updateUserLiveGps(match.coords[0], match.coords[1], 15, true);
            this.showToast(`📍 Location set to ${match.name}`);
          } else {
            // Geocode via Google Maps Geocoding API
            fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(areaName)}&key=AIzaSyDKd9IJkPHG83xJpe2Vs90E3Uzi6Xr7lLw`)
              .then(r => r.json())
              .then(data => {
                if (data && data.results && data.results[0] && data.results[0].geometry) {
                  const lat = data.results[0].geometry.location.lat;
                  const lon = data.results[0].geometry.location.lng;
                  this.currentAreaName = areaName;
                  this.updateUserLiveGps(lat, lon, 15, true);
                  this.showToast(`📍 Location set to ${areaName}`);
                } else {
                  this.showToast(`⚠️ Could not find coordinates for "${areaName}"`);
                }
              })
              .catch(() => {
                this.showToast(`⚠️ Geocoding failed for "${areaName}"`);
              });
          }
        }
      });
    }

    // Live Search Autocomplete & Destination Binding
    this.setupSearchAutocomplete();

    // Home Map: Find Routes
    const findRoutesBtn = document.getElementById('btn-find-routes');
    if (findRoutesBtn) {
      findRoutesBtn.addEventListener('click', () => {
        const destInput = document.getElementById('input-destination');
        const dest = destInput ? destInput.value.trim() : null;
        this.setDestination(dest, null, true);
        this.showScreen('routes');
      });
    }

    // Home Map: Randomize Routes Button
    const homeRandBtn = document.getElementById('btn-home-randomize-routes');
    if (homeRandBtn) {
      homeRandBtn.addEventListener('click', () => {
        this.generateRealtimeRoutes(null);
        this.showScreen('routes');
      });
    }

    // Routes Screen: Randomize Buttons
    const routesRandBtn = document.getElementById('btn-routes-randomize');
    if (routesRandBtn) {
      routesRandBtn.addEventListener('click', () => {
        this.generateRealtimeRoutes(null);
      });
    }

    const previewRandBtn = document.getElementById('btn-preview-randomize');
    if (previewRandBtn) {
      previewRandBtn.addEventListener('click', () => {
        this.generateRealtimeRoutes(null);
      });
    }

    // Quick Destination Chips (Home Map & Routes Screen)
    document.querySelectorAll('.quick-dest-chip, .route-dest-pill').forEach(chip => {
      chip.addEventListener('click', () => {
        const target = chip.getAttribute('data-dest');
        if (target) {
          this.setDestination(target, null, true);
          if (this.currentScreen !== 'routes') {
            this.showScreen('routes');
          }
        }
      });
    });

    // Routes: Start Navigation Buttons
    document.querySelectorAll('[data-start-nav]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const routeId = btn.getAttribute('data-start-nav');
        this.selectRoute(routeId, true);
      });
    });

    // Live Navigation: End Navigation
    const endNavBtn = document.getElementById('btn-end-navigation');
    if (endNavBtn) {
      endNavBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to end live navigation?')) {
          this.showScreen('home');
        }
      });
    }

    // Live Navigation: Voice audio toggle
    const audioToggleBtn = document.getElementById('btn-audio-toggle');
    if (audioToggleBtn) {
      audioToggleBtn.addEventListener('click', () => {
        this.voiceEnabled = !this.voiceEnabled;
        if (this.voiceEnabled) {
          audioToggleBtn.classList.add('text-emerald-300');
          audioToggleBtn.classList.remove('text-slate-400');
          this.speakInstruction("Voice guidance turned on. Turn left onto 2nd Avenue in 200 meters.");
        } else {
          audioToggleBtn.classList.remove('text-emerald-300');
          audioToggleBtn.classList.add('text-slate-400');
          if ('speechSynthesis' in window) window.speechSynthesis.cancel();
          alert("Voice guidance muted.");
        }
      });
    }

    // Share Location: Copy link
    const copyLinkBtn = document.getElementById('btn-copy-share-link');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', () => {
        const linkInput = document.getElementById('input-share-link');
        linkInput.select();
        navigator.clipboard.writeText(linkInput.value);
        copyLinkBtn.innerHTML = '<span>✓ Copied!</span>';
        setTimeout(() => {
          copyLinkBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect height="13" rx="2" ry="2" width="13" x="9" y="9"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg><span>Copy</span>';
        }, 2000);
      });
    }

    // WhatsApp Emergency Sharing Button
    const waShareBtn = document.getElementById('btn-share-whatsapp');
    if (waShareBtn) {
      waShareBtn.addEventListener('click', () => {
        const shareLink = document.getElementById('input-share-link').value;
        const msg = encodeURIComponent(`🚨 SafeHer EMERGENCY ALERT from Priya!\nI am currently traveling. Please monitor my live location for safety:\n${shareLink}\nGPS Location: https://maps.google.com/?q=${this.userPosition[0]},${this.userPosition[1]}`);
        window.open(`https://api.whatsapp.com/send?text=${msg}`, '_blank');
      });
    }

    // Share Location: Revoke / Stop Sharing
    const stopShareBtn = document.getElementById('btn-stop-sharing');
    if (stopShareBtn) {
      stopShareBtn.addEventListener('click', async () => {
        if (confirm('Revoke this live tracking link? Recipients will immediately lose access.')) {
          await SafeHerData.revokeLiveSession('7f3a9d24');
          const linkInput = document.getElementById('input-share-link');
          if (linkInput) linkInput.value = "[LINK REVOKED & EXPIRED]";
          alert('Live location sharing link has been revoked.');
          this.showScreen('home');
        }
      });
    }

    // Recipient View: Variant switcher (View 1 vs View 2)
    const rec1Btn = document.getElementById('btn-rec-variant-1');
    const rec2Btn = document.getElementById('btn-rec-variant-2');
    const recDetails = document.getElementById('recipient-details-panel');

    if (rec1Btn && rec2Btn && recDetails) {
      rec1Btn.addEventListener('click', () => {
        recDetails.style.display = 'block';
        rec1Btn.className = 'px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold text-xs';
        rec2Btn.className = 'px-2.5 py-1 rounded-lg text-slate-600 hover:text-slate-900 font-medium text-xs';
      });

      rec2Btn.addEventListener('click', () => {
        recDetails.style.display = 'none';
        rec2Btn.className = 'px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold text-xs';
        rec1Btn.className = 'px-2.5 py-1 rounded-lg text-slate-600 hover:text-slate-900 font-medium text-xs';
      });
    }

    // Community Alerts: Category Pills
    document.querySelectorAll('[data-alert-cat]').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('[data-alert-cat]').forEach(c => {
          c.className = 'px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition shrink-0 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200';
        });
        chip.className = 'px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition shrink-0 bg-[#0A3D2A] text-white shadow-xs';
        this.renderAlerts(chip.getAttribute('data-alert-cat'));
      });
    });

    // Nearby Facilities: Search & Category Filter
    const facilitySearchInput = document.getElementById('input-facility-search');
    if (facilitySearchInput) {
      facilitySearchInput.addEventListener('input', (e) => {
        this.renderFacilities(this.activeFacilityCat || 'All', e.target.value);
      });
    }

    document.querySelectorAll('[data-fac-cat]').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('[data-fac-cat]').forEach(c => {
          c.className = 'shrink-0 px-3.5 py-1.5 rounded-full transition bg-gray-100 hover:bg-gray-200 text-gray-700';
        });
        chip.className = 'shrink-0 px-3.5 py-1.5 rounded-full transition bg-[#0B4734] text-white shadow-xs font-semibold';
        const cat = chip.getAttribute('data-fac-cat');
        this.activeFacilityCat = cat;
        this.renderFacilities(cat, facilitySearchInput ? facilitySearchInput.value : '');
        this.refreshFacilityMarkers(cat);
      });
    });

    // Clear Facility Route Button
    const clearFacRouteBtn = document.getElementById('btn-facilities-clear-route');
    if (clearFacRouteBtn) {
      clearFacRouteBtn.addEventListener('click', () => {
        this.clearFacilityRoute();
      });
    }

    // SOS Emergency Button triggers
    const mainSosBtn = document.getElementById('sos-main-trigger');
    const headerSosBtn = document.getElementById('btn-header-sos');
    const simSosBtn = document.getElementById('btn-sim-sos');
    const cancelSosBtn = document.getElementById('btn-cancel-sos');
    const dispatchNowBtn = document.getElementById('btn-dispatch-sos-now');
    const quickSosWaBtn = document.getElementById('btn-quick-sos-whatsapp');

    if (mainSosBtn) mainSosBtn.addEventListener('click', () => this.triggerSosDistress());
    if (headerSosBtn) headerSosBtn.addEventListener('click', () => this.triggerSosDistress());
    if (simSosBtn) simSosBtn.addEventListener('click', () => this.triggerSosDistress());
    if (quickSosWaBtn) quickSosWaBtn.addEventListener('click', () => this.triggerSosDispatch());

    if (cancelSosBtn) {
      cancelSosBtn.addEventListener('click', () => {
        this.closeSosDistressModal();
      });
    }

    if (dispatchNowBtn) {
      dispatchNowBtn.addEventListener('click', () => {
        this.triggerSosDispatch();
      });
    }

    // Auth Modal Triggers
    const authTriggerBtn = document.getElementById('btn-header-auth');
    const authModal = document.getElementById('modal-auth');
    const closeAuthBtn = document.getElementById('btn-close-auth-modal');
    const tabLogin = document.getElementById('tab-auth-login');
    const tabRegister = document.getElementById('tab-auth-register');
    const tabForgot = document.getElementById('tab-auth-forgot');
    const formLogin = document.getElementById('form-auth-login');
    const formRegister = document.getElementById('form-auth-register');
    const formForgot = document.getElementById('form-auth-forgot');

    if (authTriggerBtn && authModal) {
      authTriggerBtn.addEventListener('click', () => { authModal.style.display = 'flex'; });
    }
    if (closeAuthBtn && authModal) {
      closeAuthBtn.addEventListener('click', () => { authModal.style.display = 'none'; });
    }

    const switchAuthTab = (tab) => {
      if (tab === 'login') {
        formLogin.classList.remove('hidden');
        formRegister.classList.add('hidden');
        formForgot.classList.add('hidden');
        tabLogin.className = 'flex-1 py-2 rounded-lg bg-white shadow-2xs text-slate-900 cursor-pointer font-bold';
        tabRegister.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
        tabForgot.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
      } else if (tab === 'register') {
        formLogin.classList.add('hidden');
        formRegister.classList.remove('hidden');
        formForgot.classList.add('hidden');
        tabRegister.className = 'flex-1 py-2 rounded-lg bg-white shadow-2xs text-slate-900 cursor-pointer font-bold';
        tabLogin.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
        tabForgot.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
      } else if (tab === 'forgot') {
        formLogin.classList.add('hidden');
        formRegister.classList.add('hidden');
        formForgot.classList.remove('hidden');
        tabForgot.className = 'flex-1 py-2 rounded-lg bg-white shadow-2xs text-slate-900 cursor-pointer font-bold';
        tabLogin.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
        tabRegister.className = 'flex-1 py-2 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
      }
    };

    if (tabLogin) tabLogin.addEventListener('click', () => switchAuthTab('login'));
    if (tabRegister) tabRegister.addEventListener('click', () => switchAuthTab('register'));
    if (tabForgot) tabForgot.addEventListener('click', () => switchAuthTab('forgot'));

    if (formLogin) {
      formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const pass = document.getElementById('login-password').value;
        const res = await SafeHerData.login(email, pass);
        if (res.success) {
          document.getElementById('header-user-label').innerText = res.user.name;
          authModal.style.display = 'none';
          alert(`Welcome back, ${res.user.name}!`);
          this.renderProfile();
        }
      });
    }

    if (formRegister) {
      formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        const full_name = document.getElementById('reg-name').value;
        const email = document.getElementById('reg-email').value;
        const phone = document.getElementById('reg-phone').value;
        const password = document.getElementById('reg-password').value;
        const res = await SafeHerData.register({ full_name, email, phone, password });
        if (res.success) {
          document.getElementById('header-user-label').innerText = full_name;
          authModal.style.display = 'none';
          alert(`Account created successfully! Welcome, ${full_name}.`);
          this.renderProfile();
        }
      });
    }

    if (formForgot) {
      formForgot.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email').value;
        const res = await SafeHerData.forgotPassword(email);
        alert(res.message || `Password reset link sent to ${email}`);
        switchAuthTab('login');
      });
    }

    // Quick Login Shortcuts
    const quickPriyaBtn = document.getElementById('btn-quick-login-priya');
    const quickAdminBtn = document.getElementById('btn-quick-login-admin');

    if (quickPriyaBtn) {
      quickPriyaBtn.addEventListener('click', async () => {
        await SafeHerData.login('priya@email.com', 'pass');
        document.getElementById('header-user-label').innerText = 'Priya';
        if (authModal) authModal.style.display = 'none';
        this.renderProfile();
      });
    }

    if (quickAdminBtn) {
      quickAdminBtn.addEventListener('click', async () => {
        await SafeHerData.login('admin@safeher.org', 'admin');
        document.getElementById('header-user-label').innerText = 'Admin Ananya';
        if (authModal) authModal.style.display = 'none';
        this.showScreen('admin');
      });
    }

    // Account Deletion
    const openDeleteAccBtn = document.getElementById('btn-open-delete-account');
    const deleteAccModal = document.getElementById('modal-delete-account');
    const cancelDeleteAccBtn = document.getElementById('btn-cancel-delete-account');
    const confirmDeleteAccBtn = document.getElementById('btn-confirm-delete-account');

    if (openDeleteAccBtn && deleteAccModal) {
      openDeleteAccBtn.addEventListener('click', () => { deleteAccModal.style.display = 'flex'; });
    }
    if (cancelDeleteAccBtn && deleteAccModal) {
      cancelDeleteAccBtn.addEventListener('click', () => { deleteAccModal.style.display = 'none'; });
    }
    if (confirmDeleteAccBtn && deleteAccModal) {
      confirmDeleteAccBtn.addEventListener('click', async () => {
        await SafeHerData.deleteAccount();
        deleteAccModal.style.display = 'none';
        document.getElementById('header-user-label').innerText = 'Guest';
        alert('Your account and personal data have been completely deleted.');
        this.showScreen('landing');
      });
    }

    // Admin Add Facility Modal
    const openAddFacBtn = document.getElementById('btn-open-add-facility');
    const addFacModal = document.getElementById('modal-add-facility');
    const closeAddFacBtn = document.getElementById('btn-close-facility-modal');
    const cancelAddFacBtn = document.getElementById('btn-cancel-facility-modal');
    const addFacForm = document.getElementById('form-add-facility');

    if (openAddFacBtn && addFacModal) {
      openAddFacBtn.addEventListener('click', () => { addFacModal.style.display = 'flex'; });
    }
    if (closeAddFacBtn && addFacModal) {
      closeAddFacBtn.addEventListener('click', () => { addFacModal.style.display = 'none'; });
    }
    if (cancelAddFacBtn && addFacModal) {
      cancelAddFacBtn.addEventListener('click', () => { addFacModal.style.display = 'none'; });
    }

    if (addFacForm) {
      addFacForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('new-fac-name').value;
        const category = document.getElementById('new-fac-category').value;
        const address = document.getElementById('new-fac-address').value;
        const phone = document.getElementById('new-fac-phone').value;
        const lat = parseFloat(document.getElementById('new-fac-lat').value);
        const lng = parseFloat(document.getElementById('new-fac-lng').value);
        const isOpen24 = document.getElementById('new-fac-247').checked;

        await SafeHerData.addNewFacility({ name, category, address, phone, lat, lng, isOpen24 });
        addFacModal.style.display = 'none';
        addFacForm.reset();
        this.renderFacilities('All');
        this.renderAdminDashboard();
        alert(`New monitored facility added: ${name}`);
      });
    }

    // Admin Tabs
    document.querySelectorAll('.admin-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-admin-tab');
        this.activeAdminTab = tab;
        document.querySelectorAll('.admin-tab-btn').forEach(b => {
          b.className = 'admin-tab-btn px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer';
        });
        btn.className = 'admin-tab-btn active px-4 py-2 rounded-xl bg-indigo-600 text-white cursor-pointer';

        document.querySelectorAll('.admin-tab-content').forEach(c => c.classList.add('hidden'));
        const activeContent = document.getElementById(`admin-panel-${tab}`);
        if (activeContent) activeContent.classList.remove('hidden');
      });
    });

    // Admin Refresh
    const refreshAdminBtn = document.getElementById('btn-admin-refresh');
    if (refreshAdminBtn) {
      refreshAdminBtn.addEventListener('click', async () => {
        await SafeHerData.syncWithBackend();
        this.renderAdminDashboard();
        alert('Telemetry, logs, and user records refreshed.');
      });
    }

    // Admin Facility Category Filter
    const adminFacFilter = document.getElementById('admin-fac-filter');
    if (adminFacFilter) {
      adminFacFilter.addEventListener('change', (e) => {
        this.renderAdminFacilities(e.target.value);
      });
    }

    // GPS Walk Simulation Toggle
    const simGpsBtn = document.getElementById('btn-sim-gps');
    if (simGpsBtn) {
      simGpsBtn.addEventListener('click', () => {
        this.toggleGpsSimulation();
      });
    }

    // ==========================================
    // 1. EDIT PROFILE MODAL LISTENERS
    // ==========================================
    const editProfileBtn = document.getElementById('btn-open-edit-profile');
    const editProfileModal = document.getElementById('modal-edit-profile');
    const closeEditProfileBtn = document.getElementById('btn-close-edit-profile');
    const cancelEditProfileBtn = document.getElementById('btn-cancel-edit-profile');
    const formEditProfile = document.getElementById('form-edit-profile');

    if (editProfileBtn && editProfileModal) {
      editProfileBtn.addEventListener('click', () => {
        const p = SafeHerData.profile;
        const nameInput = document.getElementById('profile-name');
        const emailInput = document.getElementById('profile-email');
        const phoneInput = document.getElementById('profile-phone');
        const homeInput = document.getElementById('profile-home');
        const workInput = document.getElementById('profile-work');
        const notesInput = document.getElementById('profile-emergency-notes');

        if (nameInput) nameInput.value = p.name || p.full_name || 'Priya';
        if (emailInput) emailInput.value = p.email || 'priya@email.com';
        if (phoneInput) phoneInput.value = p.phone || '+91 98765 43210';
        if (homeInput) homeInput.value = p.homeAddress || p.home_address || '42 Rose Garden, Anna Nagar, Chennai';
        if (workInput) workInput.value = p.workAddress || p.work_address || 'Tidel Park, Tharamani, Chennai';
        if (notesInput) notesInput.value = p.emergencyNotes || p.emergency_notes || 'Asthma patient, blood group O+';
        const editPreview = document.getElementById('edit-profile-avatar-preview');
        if (editPreview) editPreview.src = p.avatar || p.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';

        editProfileModal.style.display = 'flex';
      });
    }

    const closeEditProfileModal = () => {
      if (editProfileModal) editProfileModal.style.display = 'none';
    };

    if (closeEditProfileBtn) closeEditProfileBtn.addEventListener('click', closeEditProfileModal);
    if (cancelEditProfileBtn) cancelEditProfileBtn.addEventListener('click', closeEditProfileModal);

    // Profile Picture / Avatar Changing Listeners
    const profileAvatarContainer = document.getElementById('container-profile-avatar');
    const profileAvatarFileInput = document.getElementById('profile-avatar-file-input');
    const triggerChangePhotoBtn = document.getElementById('btn-trigger-change-photo');
    const modalUploadAvatarBtn = document.getElementById('btn-modal-upload-avatar');
    const modalAvatarFileInput = document.getElementById('modal-avatar-file-input');
    const applyAvatarUrlBtn = document.getElementById('btn-apply-avatar-url');
    const avatarUrlInput = document.getElementById('profile-avatar-url-input');

    const handleAvatarFile = (file) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        alert('Please select a valid image file (PNG, JPG, WEBP, GIF).');
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        alert('Image file is too large. Please select an image under 8MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = async (event) => {
        const dataUrl = event.target.result;
        await this.setProfileAvatar(dataUrl);
      };
      reader.readAsDataURL(file);
    };

    if (profileAvatarContainer && profileAvatarFileInput) {
      profileAvatarContainer.addEventListener('click', () => profileAvatarFileInput.click());
      profileAvatarFileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleAvatarFile(e.target.files[0]);
        }
      });
    }

    if (triggerChangePhotoBtn && profileAvatarFileInput) {
      triggerChangePhotoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        profileAvatarFileInput.click();
      });
    }

    if (modalUploadAvatarBtn && modalAvatarFileInput) {
      modalUploadAvatarBtn.addEventListener('click', () => modalAvatarFileInput.click());
      modalAvatarFileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          handleAvatarFile(e.target.files[0]);
        }
      });
    }

    document.querySelectorAll('[data-avatar-preset]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const presetUrl = btn.getAttribute('data-avatar-preset');
        if (presetUrl) {
          await this.setProfileAvatar(presetUrl);
        }
      });
    });

    if (applyAvatarUrlBtn && avatarUrlInput) {
      applyAvatarUrlBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = avatarUrlInput.value.trim();
        if (!url) return;
        await this.setProfileAvatar(url);
        avatarUrlInput.value = '';
      });
    }

    if (formEditProfile) {
      formEditProfile.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btn-submit-edit-profile');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span class="inline-block animate-spin mr-1.5">⏳</span> Saving...';
        }

        const name = document.getElementById('profile-name').value.trim();
        const email = document.getElementById('profile-email').value.trim();
        const phone = document.getElementById('profile-phone').value.trim();
        const homeAddress = document.getElementById('profile-home') ? document.getElementById('profile-home').value.trim() : '';
        const workAddress = document.getElementById('profile-work') ? document.getElementById('profile-work').value.trim() : '';
        const emergencyNotes = document.getElementById('profile-emergency-notes') ? document.getElementById('profile-emergency-notes').value.trim() : '';

        await SafeHerData.updateProfile({
          name,
          email,
          phone,
          homeAddress,
          workAddress,
          emergencyNotes
        });

        this.renderProfile();
        closeEditProfileModal();

        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<span>Save Changes</span>';
        }

        this.showToast('✅ Profile & emergency info updated successfully!');
      });
    }

    // ==========================================
    // 2. TRUSTED CONTACTS LISTENERS
    // ==========================================
    const openManageContactsBtn = document.getElementById('btn-open-trusted-contacts');
    const manageContactsModal = document.getElementById('modal-manage-contacts');
    const closeManageContactsBtn = document.getElementById('btn-close-manage-contacts');
    const closeManageContactsFooterBtn = document.getElementById('btn-close-manage-contacts-footer');
    const modalGotoSosBtn = document.getElementById('btn-modal-goto-sos');

    if (openManageContactsBtn && manageContactsModal) {
      openManageContactsBtn.addEventListener('click', () => {
        this.renderContacts();
        manageContactsModal.style.display = 'flex';
      });
    }

    const closeManageContacts = () => {
      if (manageContactsModal) manageContactsModal.style.display = 'none';
    };

    if (closeManageContactsBtn) closeManageContactsBtn.addEventListener('click', closeManageContacts);
    if (closeManageContactsFooterBtn) closeManageContactsFooterBtn.addEventListener('click', closeManageContacts);

    if (modalGotoSosBtn) {
      modalGotoSosBtn.addEventListener('click', () => {
        closeManageContacts();
        this.showScreen('sos');
        setTimeout(() => {
          const cSec = document.getElementById('contacts-section');
          if (cSec) cSec.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      });
    }

    // Add Contact Modal Triggers (from Screen 10 & modal)
    const addContactModal = document.getElementById('modal-add-contact');
    const openAddContactBtn = document.getElementById('btn-open-add-contact');
    const modalAddContactTrigger = document.getElementById('btn-modal-add-contact-trigger');
    const closeAddContactBtn = document.getElementById('btn-close-add-contact');
    const cancelAddContactBtn = document.getElementById('btn-cancel-add-contact');
    const formAddContact = document.getElementById('form-add-contact');

    const handleOpenAddContact = () => {
      if (SafeHerData.contacts.length >= 5) {
        alert('⚠️ Maximum limit reached (5 of 5 trusted contacts). Please delete an existing contact first before adding a new one.');
        return;
      }
      const nameInput = document.getElementById('contact-name');
      const phoneInput = document.getElementById('contact-phone');
      if (nameInput) nameInput.value = '';
      if (phoneInput) phoneInput.value = '+91 ';
      if (addContactModal) addContactModal.style.display = 'flex';
    };

    if (openAddContactBtn) openAddContactBtn.addEventListener('click', handleOpenAddContact);
    if (modalAddContactTrigger) modalAddContactTrigger.addEventListener('click', handleOpenAddContact);

    const closeAddContact = () => {
      if (addContactModal) addContactModal.style.display = 'none';
    };
    if (closeAddContactBtn) closeAddContactBtn.addEventListener('click', closeAddContact);
    if (cancelAddContactBtn) cancelAddContactBtn.addEventListener('click', closeAddContact);

    if (formAddContact) {
      formAddContact.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('contact-name').value.trim();
        const phone = document.getElementById('contact-phone').value.trim();
        const relationship = document.getElementById('contact-relationship').value;

        if (!name || phone.length < 5) {
          alert('Please enter a valid contact name and phone number.');
          return;
        }

        try {
          await SafeHerData.addContact({ name, phone, relationship });
          closeAddContact();
          this.renderContacts();
          this.renderProfile();
          this.showToast(`✅ Added ${name} to your trusted emergency contacts!`);
        } catch (err) {
          alert(err.message || 'Failed to add contact');
        }
      });
    }

    // ==========================================
    // 3. MY ROUTES & SAVED CORRIDORS LISTENERS
    // ==========================================
    const openMyRoutesBtn = document.getElementById('btn-open-my-routes');
    if (openMyRoutesBtn) {
      openMyRoutesBtn.addEventListener('click', () => {
        this.showScreen('routes');
      });
    }

    // Saved Route Quick Pills in Screen 3
    document.querySelectorAll('[data-select-saved-route]').forEach(pill => {
      pill.addEventListener('click', () => {
        const routeId = pill.getAttribute('data-select-saved-route');
        this.selectRoute(routeId, false);
        this.showToast(`🗺️ Loaded safe corridor: ${this.activeRoute.name}`);
      });
    });
  },

  setupSearchAutocomplete() {
    const destInput = document.getElementById('input-destination');
    const dropdown = document.getElementById('search-suggestions-dropdown');
    const routesSearchInput = document.getElementById('input-routes-search-dest');
    const routesDropdown = document.getElementById('routes-search-suggestions-dropdown');
    const routesSearchGo = document.getElementById('btn-routes-search-go');

    const renderSuggestions = (inputEl, dropdownEl, query, isRoutesScreen = false) => {
      if (!inputEl || !dropdownEl) return;
      const q = (query || '').trim().toLowerCase();
      if (!q) {
        dropdownEl.classList.add('hidden');
        dropdownEl.innerHTML = '';
        return;
      }

      // Filter from destinationPresets
      const matches = this.destinationPresets.filter(p =>
        p.name.toLowerCase().includes(q) || (p.area && p.area.toLowerCase().includes(q))
      ).slice(0, 7);

      let html = '';
      if (matches.length > 0) {
        html = matches.map(item => {
          const dLat = (item.coords[0] - this.userPosition[0]) * 111;
          const dLng = (item.coords[1] - this.userPosition[1]) * 111 * Math.cos(this.userPosition[0] * Math.PI / 180);
          const distKm = Math.sqrt(dLat * dLat + dLng * dLng).toFixed(1);
          return `
            <div class="search-suggestion-item p-3 hover:bg-emerald-50/70 cursor-pointer flex items-center justify-between transition group" data-name="${item.name}" data-lat="${item.coords[0]}" data-lng="${item.coords[1]}">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-8 h-8 rounded-xl bg-slate-100 group-hover:bg-emerald-100 text-slate-700 group-hover:text-emerald-700 flex items-center justify-center shrink-0 text-xs">📍</span>
                <div class="min-w-0">
                  <div class="text-xs sm:text-sm font-bold text-slate-900 truncate">${item.name}</div>
                  <div class="text-[11px] text-slate-500">${item.area || 'Chennai'} • Verified Safety Corridor</div>
                </div>
              </div>
              <span class="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">${distKm} km</span>
            </div>
          `;
        }).join('');
      } else {
        html = `
          <div class="search-suggestion-item p-3 hover:bg-emerald-50/70 cursor-pointer flex items-center gap-3 transition" data-name="${query.trim()}">
            <span class="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 text-sm">🔍</span>
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-bold text-slate-900">Search for "${query.trim()}"</div>
              <div class="text-[11px] text-slate-500">Calculate real-time safe corridors to this location</div>
            </div>
          </div>
        `;
      }

      dropdownEl.innerHTML = html;
      dropdownEl.classList.remove('hidden');

      dropdownEl.querySelectorAll('.search-suggestion-item').forEach(item => {
        item.addEventListener('click', () => {
          const name = item.getAttribute('data-name');
          const lat = item.getAttribute('data-lat');
          const lng = item.getAttribute('data-lng');
          const coords = (lat && lng) ? [parseFloat(lat), parseFloat(lng)] : null;
          inputEl.value = name;
          dropdownEl.classList.add('hidden');
          this.setDestination(name, coords, true);
          if (!isRoutesScreen) {
            this.showScreen('routes');
          }
        });
      });
    };

    if (destInput && dropdown) {
      destInput.addEventListener('input', (e) => {
        renderSuggestions(destInput, dropdown, e.target.value, false);
      });

      destInput.addEventListener('focus', () => {
        if (destInput.value.trim().length > 1) {
          renderSuggestions(destInput, dropdown, destInput.value, false);
        }
      });

      destInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          dropdown.classList.add('hidden');
          const val = destInput.value.trim();
          if (val) {
            this.setDestination(val, null, true);
            this.showScreen('routes');
          }
        }
      });
    }

    if (routesSearchInput && routesDropdown) {
      routesSearchInput.addEventListener('input', (e) => {
        renderSuggestions(routesSearchInput, routesDropdown, e.target.value, true);
      });

      routesSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          routesDropdown.classList.add('hidden');
          const val = routesSearchInput.value.trim();
          if (val) {
            this.setDestination(val, null, true);
          }
        }
      });
    }

    if (routesSearchGo && routesSearchInput) {
      routesSearchGo.addEventListener('click', () => {
        if (routesDropdown) routesDropdown.classList.add('hidden');
        const val = routesSearchInput.value.trim();
        if (val) {
          this.setDestination(val, null, true);
        }
      });
    }

    // Close dropdowns on outside click
    document.addEventListener('click', (e) => {
      if (dropdown && !dropdown.contains(e.target) && e.target !== destInput) {
        dropdown.classList.add('hidden');
      }
      if (routesDropdown && !routesDropdown.contains(e.target) && e.target !== routesSearchInput) {
        routesDropdown.classList.add('hidden');
      }
    });
  },

  renderAdminDashboard() {
    // KPI Updates
    const usersCount = SafeHerData.users ? SafeHerData.users.length : 4;
    const facCount = SafeHerData.facilities ? SafeHerData.facilities.length : 14;

    const kpiUsers = document.getElementById('admin-kpi-users');
    const kpiFac = document.getElementById('admin-kpi-facilities');

    if (kpiUsers) kpiUsers.innerText = usersCount;
    if (kpiFac) kpiFac.innerText = facCount;

    // Render Tables
    this.renderAdminUsers();
    this.renderAdminFacilities('All');
    this.renderAdminLogs();
    this.renderAdminAudit();
  },

  renderAdminUsers() {
    const tbody = document.getElementById('admin-users-table-body');
    if (!tbody || !SafeHerData.users) return;

    tbody.innerHTML = SafeHerData.users.map(u => `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3 px-4 font-bold text-slate-900">${u.name || u.full_name}</td>
        <td class="py-3 px-4 font-mono text-slate-600">${u.email}<br><span class="text-slate-400 text-[10px]">${u.phone || ''}</span></td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${u.role === 'admin' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'} uppercase">${u.role || 'user'}</span>
        </td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">${u.status || 'Active'}</span>
        </td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-1.5">
            <button onclick="SafeHerApp.toggleUserStatus('${u.id}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer">
              ${u.status === 'Suspended' ? 'Activate' : 'Suspend'}
            </button>
            <button onclick="SafeHerApp.deleteUserAccount('${u.id}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold cursor-pointer">
              Delete
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  async toggleUserStatus(userId) {
    const u = SafeHerData.users.find(x => x.id === userId);
    if (!u) return;
    const nextStatus = u.status === 'Suspended' ? 'Active' : 'Suspended';
    await SafeHerData.updateUserStatus(userId, nextStatus);
    u.status = nextStatus;
    this.renderAdminUsers();
  },

  async deleteUserAccount(userId) {
    if (confirm('Permanently delete this user record?')) {
      await SafeHerData.deleteUser(userId);
      this.renderAdminUsers();
    }
  },

  renderAdminFacilities(cat = 'All') {
    const tbody = document.getElementById('admin-facilities-table-body');
    if (!tbody || !SafeHerData.facilities) return;

    let items = SafeHerData.facilities;
    if (cat && cat !== 'All') {
      items = items.filter(f => f.category.toLowerCase() === cat.toLowerCase());
    }

    tbody.innerHTML = items.map(f => `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-3 px-4 font-bold text-slate-900">${f.name}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">${f.category}</span>
        </td>
        <td class="py-3 px-4 text-slate-600 max-w-xs truncate">${f.address}</td>
        <td class="py-3 px-4 font-mono text-slate-500">${f.phone || 'N/A'}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${f.isOpen24 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}">
            ${f.isOpen24 ? '24/7' : 'Standard'}
          </span>
        </td>
        <td class="py-3 px-4">
          <button onclick="SafeHerApp.removeAdminFacility('${f.id}')" class="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-600 text-[11px] font-semibold cursor-pointer">
            Remove
          </button>
        </td>
      </tr>
    `).join('');
  },

  async removeAdminFacility(id) {
    if (confirm('De-register this facility from safety monitoring?')) {
      await SafeHerData.removeFacility(id);
      this.renderAdminFacilities();
      this.renderFacilities('All');
    }
  },

  renderAdminLogs() {
    const container = document.getElementById('admin-logs-container');
    if (!container || !SafeHerData.activityLogs) return;

    container.innerHTML = SafeHerData.activityLogs.map(l => {
      const isWarn = l.level === 'WARN';
      const isCrit = l.level === 'CRITICAL';
      const badgeCls = isCrit ? 'bg-red-100 text-red-800' : isWarn ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800';

      return `
        <div class="py-2.5 flex items-start gap-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls} uppercase shrink-0">${l.level || 'INFO'}</span>
          <span class="text-slate-400 shrink-0 text-[11px]">${l.time || 'Today'}</span>
          <span class="text-slate-800 flex-1">${l.msg || l.message}</span>
        </div>
      `;
    }).join('');
  },

  renderAdminAudit() {
    const container = document.getElementById('admin-audit-container');
    if (!container || !SafeHerData.auditLogs) return;

    container.innerHTML = SafeHerData.auditLogs.map(a => `
      <div class="py-3 flex items-start justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-900">${a.admin || a.admin_name}</span>
            <span class="px-1.5 py-0.2 rounded text-[9px] font-mono uppercase bg-slate-100 text-slate-600">${a.action}</span>
          </div>
          <p class="text-slate-600 mt-0.5 text-xs">${a.details}</p>
        </div>
        <span class="text-slate-400 text-xs shrink-0">${a.time || 'Today'}</span>
      </div>
    `).join('');
  },

  // ==========================================
  // ROUTE SELECTION & NAVIGATION HUD LOGIC
  // ==========================================
  selectRoute(routeId, startNav = false) {
    const r = SafeHerData.routes.find(item => item.id === routeId) || SafeHerData.routes[0];
    this.activeRoute = r;

    // 1. Update Route Cards Selection Styling
    ['r1', 'r2', 'r3'].forEach(id => {
      const card = document.getElementById(`route-card-${id}`);
      if (!card) return;

      // Reset base classes
      card.classList.remove(
        'border-emerald-600', 'bg-emerald-50/20', 'ring-2', 'ring-emerald-500/20', 'shadow-md',
        'border-blue-600', 'bg-blue-50/20', 'ring-blue-500/20',
        'border-amber-600', 'bg-amber-50/20', 'ring-amber-500/20',
        'scale-[1.01]'
      );
      card.classList.add('border-slate-200', 'bg-white');

      // Update Radio circle
      const radio = card.querySelector('.route-card-radio');
      if (radio) {
        radio.innerHTML = '<span class="w-2.5 h-2.5 rounded-full bg-slate-300"></span>';
        radio.className = 'route-card-radio w-6 h-6 rounded-full border-2 border-slate-300 flex items-center justify-center shrink-0 transition-all';
      }
    });

    const activeCard = document.getElementById(`route-card-${r.id}`);
    if (activeCard) {
      activeCard.classList.remove('border-slate-200', 'bg-white');
      if (r.id === 'r1') {
        activeCard.classList.add('border-emerald-600', 'bg-emerald-50/20', 'ring-2', 'ring-emerald-500/20', 'shadow-md', 'scale-[1.01]');
        const radio = activeCard.querySelector('.route-card-radio');
        if (radio) {
          radio.className = 'route-card-radio w-6 h-6 rounded-full border-2 border-emerald-600 flex items-center justify-center shrink-0 transition-all bg-emerald-50';
          radio.innerHTML = '<span class="w-3 h-3 rounded-full bg-emerald-600"></span>';
        }
      } else if (r.id === 'r2') {
        activeCard.classList.add('border-blue-600', 'bg-blue-50/20', 'ring-2', 'ring-blue-500/20', 'shadow-md', 'scale-[1.01]');
        const radio = activeCard.querySelector('.route-card-radio');
        if (radio) {
          radio.className = 'route-card-radio w-6 h-6 rounded-full border-2 border-blue-600 flex items-center justify-center shrink-0 transition-all bg-blue-50';
          radio.innerHTML = '<span class="w-3 h-3 rounded-full bg-blue-600"></span>';
        }
      } else if (r.id === 'r3') {
        activeCard.classList.add('border-amber-600', 'bg-amber-50/20', 'ring-2', 'ring-amber-500/20', 'shadow-md', 'scale-[1.01]');
        const radio = activeCard.querySelector('.route-card-radio');
        if (radio) {
          radio.className = 'route-card-radio w-6 h-6 rounded-full border-2 border-amber-600 flex items-center justify-center shrink-0 transition-all bg-amber-50';
          radio.innerHTML = '<span class="w-3 h-3 rounded-full bg-amber-600"></span>';
        }
      }
    }

    // 2. Synchronize Quick Saved Route Pills (if present)
    document.querySelectorAll('[data-select-saved-route]').forEach(pill => {
      if (pill.getAttribute('data-select-saved-route') === r.id) {
        pill.className = 'saved-route-pill active px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-800 text-white shadow-xs transition flex items-center gap-2 cursor-pointer';
      } else {
        pill.className = 'saved-route-pill px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition flex items-center gap-2 cursor-pointer';
      }
    });

    // 3. Update Preview Map Polyline with Live Multi-Route Traffic & Badges
    if (this.maps.preview) {
      this.updateDestinationMarkersAcrossMaps();
      SafeHerMap.drawMultiRoutes(this.maps.preview, SafeHerData.routes, r.id, (id) => this.selectRoute(id, false));
      setTimeout(() => this.maps.preview.invalidateSize(), 50);
    }

    const previewBadge = document.querySelector('#routes-preview-container span.text-brand-700');
    if (previewBadge) {
      previewBadge.innerText = `${r.name} (${r.distance} • ${r.time}) • Safety: ${r.score}/100`;
    }

    const previewTitleEl = document.getElementById('preview-route-title');
    if (previewTitleEl) {
      previewTitleEl.innerText = `${r.name} (${r.distance} • ${r.time})`;
    }

    // 4. Render Corridor Facilities & Checkpoints Panel
    this.renderRouteCheckpoints(r);

    // 5. If startNav was requested, immediately transition to Live Navigation HUD
    if (startNav) {
      this.showScreen('navigation');
      this.updateDestinationMarkersAcrossMaps();
      this.updateNavigationHUD();
      if (this.maps.nav) {
        SafeHerMap.drawRoute(this.maps.nav, r.waypoints, r.color, r.glowColor);
        if (this.navUserMarker) {
          this.userPosition = [...r.waypoints[0]];
          this.navUserMarker.setLatLng(this.userPosition);
          this.maps.nav.setView(this.userPosition, 16);
        }
      }
      this.startRealtimeNavigation(r);
      const destName = (this.searchedDestination && this.searchedDestination.name) || 'your destination';
      this.speakInstruction(`Starting live navigation towards ${destName} via ${r.name}. Distance: ${r.distance}, travel time: ${r.time}. Safety score: ${r.score} out of 100.`);
      this.showToast(`🚀 Live navigation started towards ${destName}`);
    }
  },

  calculateBearing(lat1, lon1, lat2, lon2) {
    const toRad = deg => deg * Math.PI / 180;
    const toDeg = rad => rad * 180 / Math.PI;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    const brng = toDeg(Math.atan2(y, x));
    return (brng + 360) % 360;
  },

  startRealtimeNavigation(route = null) {
    if (this.liveNavTimer) clearInterval(this.liveNavTimer);
    const active = route || this.activeRoute;
    if (!active || !active.waypoints || active.waypoints.length < 2) return;

    this.liveNavStep = 0;
    const totalSteps = active.waypoints.length;
    const stepStride = totalSteps > 60 ? Math.max(2, Math.round(totalSteps / 45)) : 1;

    this.liveNavTimer = setInterval(() => {
      if (this.currentScreen !== 'navigation') {
        clearInterval(this.liveNavTimer);
        return;
      }

      if (this.liveNavStep < totalSteps - 1) {
        const prevStep = this.liveNavStep;
        this.liveNavStep = Math.min(totalSteps - 1, this.liveNavStep + stepStride);
        const [curLat, curLng] = active.waypoints[this.liveNavStep];
        const prev = active.waypoints[prevStep];
        const heading = this.calculateBearing(prev[0], prev[1], curLat, curLng);

        this.updateUserLiveGps(curLat, curLng, 8, true, heading);

        // Decrement remaining distance & time
        const pctRemaining = (totalSteps - 1 - this.liveNavStep) / (totalSteps - 1);
        const originalKm = parseFloat(active.distance) || 5.0;
        const originalMins = parseInt(active.time) || 18;

        const remainingKm = Math.max(0.1, (originalKm * pctRemaining)).toFixed(1);
        const remainingMins = Math.max(1, Math.round(originalMins * pctRemaining));

        const metricsEl = document.getElementById('nav-route-metrics');
        if (metricsEl) metricsEl.innerText = `${remainingKm} km • ${remainingMins} mins`;

        // Update real turn-by-turn road instruction if steps are available
        if (active.steps && active.steps.length > 0) {
          const stepIdx = Math.min(active.steps.length - 1, Math.floor((1 - pctRemaining) * active.steps.length));
          const currentRoadStep = active.steps[stepIdx];
          const turnInstructionEl = document.getElementById('nav-turn-instruction');
          if (turnInstructionEl && currentRoadStep) {
            turnInstructionEl.innerText = currentRoadStep.text || currentRoadStep.instruction || 'Head straight';
          }
          const turnDistEl = document.getElementById('nav-turn-distance');
          if (turnDistEl) {
            turnDistEl.innerText = currentRoadStep?.distance || `${Math.max(25, Math.round(300 * pctRemaining))} m`;
          }
        } else {
          const turnDistEl = document.getElementById('nav-turn-distance');
          if (turnDistEl) {
            const meters = Math.max(25, Math.round(300 * pctRemaining));
            turnDistEl.innerText = `${meters} m`;
          }
        }
      } else {
        // Reached destination!
        clearInterval(this.liveNavTimer);
        const targetName = (this.searchedDestination && this.searchedDestination.name) || 'your destination';
        this.speakInstruction(`You have arrived safely at ${targetName}. Emergency support zones are nearby.`);
        this.showToast(`🏁 Arrived safely at ${targetName}!`);
      }
    }, 1200);
  },

  resolveDestinationLocation(query) {
    if (!query || typeof query !== 'string') {
      return this.destinationPresets[0];
    }
    const cleanQuery = query.trim().toLowerCase();

    // 0. Check SafeHerData.facilities first for exact or fuzzy match
    if (SafeHerData && Array.isArray(SafeHerData.facilities)) {
      const facMatch = SafeHerData.facilities.find(f =>
        f.name.toLowerCase() === cleanQuery ||
        f.name.toLowerCase().includes(cleanQuery) ||
        cleanQuery.includes(f.name.toLowerCase())
      );
      if (facMatch) {
        return {
          name: facMatch.name,
          coords: [facMatch.lat, facMatch.lng],
          area: facMatch.address || facMatch.category
        };
      }
    }

    // 1. Exact or partial match in preset catalogue
    const exact = this.destinationPresets.find(p => p.name.toLowerCase() === cleanQuery);
    if (exact) return exact;

    const contains = this.destinationPresets.find(p => p.name.toLowerCase().includes(cleanQuery) || (p.area && p.area.toLowerCase().includes(cleanQuery)));
    if (contains) return contains;

    // 2. Keyword matches
    const words = cleanQuery.split(/[\s,.-]+/).filter(w => w.length > 2);
    for (const w of words) {
      const match = this.destinationPresets.find(p =>
        p.name.toLowerCase().includes(w) || (p.area && p.area.toLowerCase().includes(w))
      );
      if (match) return match;
    }

    // 3. Coordinate check: e.g. "13.05, 80.25"
    const coordMatch = query.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (coordMatch) {
      const lat = parseFloat(coordMatch[1]);
      const lng = parseFloat(coordMatch[2]);
      if (!isNaN(lat) && !isNaN(lng)) {
        return {
          name: query.trim(),
          coords: [lat, lng],
          area: 'Custom Coordinates'
        };
      }
    }

    // 4. Deterministic hash offset within Chennai metropolitan bounds
    let hash = 0;
    for (let i = 0; i < query.length; i++) {
      hash = (hash << 5) - hash + query.charCodeAt(i);
      hash |= 0;
    }
    const norm1 = Math.abs(hash % 1000) / 1000;
    const norm2 = Math.abs((hash >> 3) % 1000) / 1000;
    const lat = 12.93 + norm1 * 0.18;
    const lng = 80.15 + norm2 * 0.12;

    return {
      name: query.trim(),
      coords: [Number(lat.toFixed(5)), Number(lng.toFixed(5))],
      area: 'Searched Area'
    };
  },

  setDestination(destName, destCoords = null, autoGenerate = true) {
    let resolved = null;
    if (destCoords && Array.isArray(destCoords) && destCoords.length === 2) {
      resolved = { name: destName || 'Selected Destination', coords: destCoords, area: 'Selected Area' };
    } else if (destName) {
      resolved = this.resolveDestinationLocation(destName);
    } else {
      resolved = this.destinationPresets[0];
    }

    this.searchedDestination = resolved;

    // Update Input fields
    const destInput = document.getElementById('input-destination');
    if (destInput && destInput.value !== resolved.name) {
      destInput.value = resolved.name;
    }

    const routesSearchInput = document.getElementById('input-routes-search-dest');
    if (routesSearchInput && routesSearchInput.value !== resolved.name) {
      routesSearchInput.value = resolved.name;
    }

    // Update Badges across screens
    const destBadge = document.getElementById('route-dest-badge');
    if (destBadge) destBadge.innerText = resolved.name;

    const navDestName = document.getElementById('nav-destination-name');
    if (navDestName) navDestName.innerText = resolved.name;

    const navDestBadge = document.getElementById('nav-destination-badge');
    if (navDestBadge) navDestBadge.innerText = `🏁 ${resolved.name}`;

    // Update Destination Markers on all active maps
    this.updateDestinationMarkersAcrossMaps();

    if (autoGenerate) {
      this.generateRealtimeRoutes(resolved.name, resolved.coords);
    }

    return resolved;
  },

  updateDestinationMarkersAcrossMaps() {
    if (!this.searchedDestination || !this.searchedDestination.coords) return;
    const { name, coords } = this.searchedDestination;

    // 1. Home Map
    if (this.maps.home) {
      if (this.destinationMarkers.home) {
        this.destinationMarkers.home.remove();
      }
      this.destinationMarkers.home = SafeHerMap.createDestinationMarker(coords[0], coords[1], name).addTo(this.maps.home);
    }

    // 2. Preview Map
    if (this.maps.preview) {
      if (this.destinationMarkers.preview) {
        this.destinationMarkers.preview.remove();
      }
      this.destinationMarkers.preview = SafeHerMap.createDestinationMarker(coords[0], coords[1], name).addTo(this.maps.preview);
    }

    // 3. Navigation Map
    if (this.maps.nav) {
      if (this.destinationMarkers.nav) {
        this.destinationMarkers.nav.remove();
      }
      this.destinationMarkers.nav = SafeHerMap.createDestinationMarker(coords[0], coords[1], name).addTo(this.maps.nav);
    }

    // 4. Recipient Map
    if (this.maps.recipient) {
      if (this.destinationMarkers.recipient) {
        this.destinationMarkers.recipient.remove();
      }
      this.destinationMarkers.recipient = SafeHerMap.createDestinationMarker(coords[0], coords[1], `Priya's Destination: ${name}`).addTo(this.maps.recipient);
    }
  },

  generateRoadNetworkWaypoints(start, end, corridorStyle = 'safe') {
    const points = [];
    points.push([...start]);

    const latDiff = end[0] - start[0];
    const lngDiff = end[1] - start[1];
    const totalDistKm = Math.sqrt(Math.pow(latDiff * 111, 2) + Math.pow(lngDiff * 111 * Math.cos(start[0] * Math.PI / 180), 2));

    // Number of street blocks based on distance
    const blocks = Math.max(8, Math.min(22, Math.round(totalDistKm * 4.2)));

    let curLat = start[0];
    let curLng = start[1];

    let latOffset = 0;
    let lngOffset = 0;
    if (corridorStyle === 'safe') {
      latOffset = -0.0035;
      lngOffset = 0.0040;
    } else if (corridorStyle === 'arterial') {
      latOffset = 0.0050;
      lngOffset = -0.0045;
    } else {
      latOffset = 0.0008;
      lngOffset = -0.0008;
    }

    for (let i = 1; i < blocks; i++) {
      const progress = i / blocks;
      const arc = Math.sin(progress * Math.PI);

      // Alternate along orthogonal street directions (turning at 90° intersections)
      if (i % 2 === 1) {
        curLng = start[1] + (lngDiff + lngOffset * arc) * progress;
      } else {
        curLat = start[0] + (latDiff + latOffset * arc) * progress;
      }

      // Small realistic street jitter
      const streetJitter = ((i * 13) % 7 - 3) * 0.00012;
      points.push([
        Number((curLat + streetJitter).toFixed(5)),
        Number((curLng + streetJitter).toFixed(5))
      ]);
    }

    points.push([...end]);
    return points;
  },

  interpolateCorridorWaypoints(start, end, count = 7, curvature = 0.005) {
    const style = curvature > 0.003 ? 'safe' : curvature < -0.003 ? 'arterial' : 'shortest';
    return this.generateRoadNetworkWaypoints(start, end, style);
  },

  async fetchLiveRoadRoutes(start, end, targetName) {
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') ? window.location.origin : 'http://localhost:5000';
    // 1. Try backend calculate endpoint first
    try {
      const beUrl = `${origin}/api/routes/calculate?startLat=${start[0]}&startLng=${start[1]}&endLat=${end[0]}&endLng=${end[1]}&destName=${encodeURIComponent(targetName)}`;
      const res = await fetch(beUrl);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.routes && json.routes.length === 3) {
          return {
            r1Road: json.routes[0],
            r2Road: json.routes[1],
            r3Road: json.routes[2]
          };
        }
      }
    } catch (e) {
      console.warn('[SafeHerApp] Backend route calculation endpoint unavailable, trying direct OSRM:', e);
    }

    // 2. Direct online routing service fallback
    const midLat = (start[0] + end[0]) / 2;
    const midLng = (start[1] + end[1]) / 2;
    const viaSafe = [midLat - 0.005, midLng + 0.006];
    const viaArterial = [midLat + 0.008, midLng - 0.007];

    const fetchSingleOsrm = async (st, en, via = null) => {
      try {
        let coords = `${st[1]},${st[0]}`;
        if (via) coords += `;${via[1]},${via[0]}`;
        coords += `;${en[1]},${en[0]}`;

        const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.code === 'Ok' && data.routes && data.routes.length) {
          const r = data.routes[0];
          const waypoints = r.geometry.coordinates.map(pt => [Number(pt[1].toFixed(5)), Number(pt[0].toFixed(5))]);
          const steps = [];
          (r.legs || []).forEach(leg => {
            (leg.steps || []).forEach(s => {
              if (s.name || s.maneuver) {
                steps.push({
                  text: `${s.maneuver.type || 'proceed'} ${s.maneuver.modifier || ''} onto ${s.name || 'main road'}`.trim(),
                  distance: `${Math.round(s.distance)} m`,
                  street: s.name || ''
                });
              }
            });
          });
          return {
            distance: `${(r.distance / 1000).toFixed(1)} km`,
            time: `${Math.max(5, Math.round(r.duration / 60))} mins`,
            waypoints,
            steps,
            firstManeuver: steps[0] || { text: `Head straight towards ${targetName}`, distance: '200 m' }
          };
        }
      } catch (err) {
        console.warn('[SafeHerApp] Direct OSRM request failed:', err);
      }
      return null;
    };

    const [r1Road, r2Road, r3Road] = await Promise.all([
      fetchSingleOsrm(start, end, viaSafe),
      fetchSingleOsrm(start, end),
      fetchSingleOsrm(start, end, viaArterial)
    ]);

    return { r1Road, r2Road, r3Road };
  },

  generateRealtimeRoutes(destName = null, destCoords = null) {
    let targetDest = null;
    if (!destName && !destCoords) {
      // Pick random destination preset
      const randIdx = Math.floor(Math.random() * this.destinationPresets.length);
      targetDest = this.destinationPresets[randIdx];
    } else if (destCoords) {
      targetDest = { name: destName || 'Destination', coords: destCoords, area: 'Selected' };
    } else {
      targetDest = this.resolveDestinationLocation(destName);
    }

    this.searchedDestination = targetDest;

    const start = [...this.userPosition];
    const end = [...targetDest.coords];

    const dLat = (end[0] - start[0]) * 111;
    const dLng = (end[1] - start[1]) * 111 * Math.cos(start[0] * Math.PI / 180);
    const baseKm = Math.max(1.8, Math.sqrt(dLat * dLat + dLng * dLng));

    // Synthesize Route 1: Support-Facility-Based Route (Road network grid)
    const r1Distance = (baseKm * 1.15).toFixed(1) + ' km';
    const r1Time = Math.max(10, Math.round(baseKm * 3.2)) + ' mins';
    const r1Score = Math.floor(92 + Math.random() * 6);
    const r1Waypoints = this.generateRoadNetworkWaypoints(start, end, 'safe');

    // Synthesize Route 2: Shortest Route (Direct road network grid)
    const r2Distance = (baseKm * 1.02).toFixed(1) + ' km';
    const r2Time = Math.max(8, Math.round(baseKm * 3.6)) + ' mins';
    const r2Score = Math.floor(72 + Math.random() * 7);
    const r2Waypoints = this.generateRoadNetworkWaypoints(start, end, 'shortest');

    // Synthesize Route 3: Fastest Route (Arterial bypass road network grid)
    const r3Distance = (baseKm * 1.28).toFixed(1) + ' km';
    const r3Time = Math.max(7, Math.round(baseKm * 2.3)) + ' mins';
    const r3Score = Math.floor(82 + Math.random() * 6);
    const r3Waypoints = this.generateRoadNetworkWaypoints(start, end, 'arterial');

    SafeHerData.routes = [
      {
        id: 'r1',
        name: 'Support-Facility-Based Route',
        isRecommended: true,
        tag: 'Recommended',
        tagline: `Route via high-security corridor to ${targetDest.name}`,
        distance: r1Distance,
        time: r1Time,
        score: r1Score,
        color: '#059669',
        glowColor: '#a7f3d0',
        lighting: '96% Well-lit (CCTV Verified)',
        cctvCount: Math.floor(14 + Math.random() * 10),
        policeCount: Math.floor(3 + Math.random() * 2),
        hospitalCount: Math.floor(2 + Math.random() * 2),
        pharmacyCount: Math.floor(3 + Math.random() * 3),
        metroCount: Math.floor(1 + Math.random() * 2),
        petrolCount: 2,
        firstManeuver: {
          text: `Turn left in 200 m towards ${targetDest.name}`,
          distance: '200 m',
          direction: 'left'
        },
        checkpoints: [
          { name: 'Police Assistance Booth', category: 'Police', distance: '0.4 km', phone: '044-26211234', lat: r1Waypoints[1]?.[0] || start[0], lng: r1Waypoints[1]?.[1] || start[1], is247: true },
          { name: 'Apollo Emergency Medical Center', category: 'Hospital', distance: '1.2 km', phone: '044-28211111', lat: r1Waypoints[3]?.[0] || start[0], lng: r1Waypoints[3]?.[1] || start[1], is247: true },
          { name: '24/7 Monitored Pharmacy', category: 'Pharmacy', distance: '1.8 km', phone: '044-26213344', lat: r1Waypoints[4]?.[0] || start[0], lng: r1Waypoints[4]?.[1] || start[1], is247: true },
          { name: 'Transit Interchange Metro Station', category: 'Metro', distance: '2.4 km', phone: '044-24356789', lat: r1Waypoints[5]?.[0] || start[0], lng: r1Waypoints[5]?.[1] || start[1], is247: false }
        ],
        waypoints: r1Waypoints
      },
      {
        id: 'r2',
        name: 'Shortest Route',
        isRecommended: false,
        tag: 'Shortest Distance',
        tagline: `Direct shortest link to ${targetDest.name}`,
        distance: r2Distance,
        time: r2Time,
        score: r2Score,
        color: '#0284c7',
        glowColor: '#bae6fd',
        lighting: '69% Moderately lit',
        cctvCount: 6,
        policeCount: 1,
        hospitalCount: 1,
        pharmacyCount: 2,
        metroCount: 0,
        petrolCount: 1,
        firstManeuver: {
          text: `Head straight in 150 m towards ${targetDest.name}`,
          distance: '150 m',
          direction: 'straight'
        },
        checkpoints: [
          { name: 'Local Police Sub-Station', category: 'Police', distance: '0.9 km', phone: '044-26442233', lat: r2Waypoints[1]?.[0] || start[0], lng: r2Waypoints[1]?.[1] || start[1], is247: true },
          { name: 'Community Clinic', category: 'Hospital', distance: '1.6 km', phone: '044-26441122', lat: r2Waypoints[2]?.[0] || start[0], lng: r2Waypoints[2]?.[1] || start[1], is247: false },
          { name: 'QuickMed Chemist', category: 'Pharmacy', distance: '2.1 km', phone: '044-26443344', lat: r2Waypoints[3]?.[0] || start[0], lng: r2Waypoints[3]?.[1] || start[1], is247: true }
        ],
        waypoints: r2Waypoints
      },
      {
        id: 'r3',
        name: 'Fastest Route',
        isRecommended: false,
        tag: 'Lowest Time',
        tagline: `Lowest travel time to ${targetDest.name} via arterial bypass`,
        distance: r3Distance,
        time: r3Time,
        score: r3Score,
        color: '#d97706',
        glowColor: '#fde68a',
        lighting: '88% Arterial road lighting',
        cctvCount: 12,
        policeCount: 1,
        hospitalCount: 1,
        pharmacyCount: 2,
        metroCount: 1,
        petrolCount: 3,
        firstManeuver: {
          text: `Take ramp onto arterial bypass towards ${targetDest.name}`,
          distance: '300 m',
          direction: 'right'
        },
        checkpoints: [
          { name: 'Highway Patrol Station', category: 'Police', distance: '1.1 km', phone: '044-26880011', lat: r3Waypoints[1]?.[0] || start[0], lng: r3Waypoints[1]?.[1] || start[1], is247: true },
          { name: 'Multi-Speciality Hospital', category: 'Hospital', distance: '2.5 km', phone: '044-26268844', lat: r3Waypoints[3]?.[0] || start[0], lng: r3Waypoints[3]?.[1] || start[1], is247: true },
          { name: 'Expressway Shell Fuel & Mart', category: 'Petrol Station', distance: '3.6 km', phone: '044-26882233', lat: r3Waypoints[4]?.[0] || start[0], lng: r3Waypoints[4]?.[1] || start[1], is247: true }
        ],
        waypoints: r3Waypoints
      }
    ];

    this.activeRoute = SafeHerData.routes[0];

    const destInput = document.getElementById('input-destination');
    if (destInput && destInput.value !== targetDest.name) destInput.value = targetDest.name;

    const routesSearchInput = document.getElementById('input-routes-search-dest');
    if (routesSearchInput && routesSearchInput.value !== targetDest.name) routesSearchInput.value = targetDest.name;

    const destBadge = document.getElementById('route-dest-badge');
    if (destBadge) destBadge.innerText = targetDest.name;

    const navDestName = document.getElementById('nav-destination-name');
    if (navDestName) navDestName.innerText = targetDest.name;

    const navDestBadge = document.getElementById('nav-destination-badge');
    if (navDestBadge) navDestBadge.innerText = `🏁 ${targetDest.name}`;

    // Update destination markers on all maps immediately
    this.updateDestinationMarkersAcrossMaps();

    this.renderRouteCards();
    this.selectRoute('r1', false);

    // Asynchronously snap to exact road network geometries
    this.fetchLiveRoadRoutes(start, end, targetDest.name).then(roads => {
      if (!roads) return;
      const { r1Road, r2Road, r3Road } = roads;
      let updated = false;

      if (r1Road && r1Road.waypoints && r1Road.waypoints.length > 5) {
        SafeHerData.routes[0].waypoints = r1Road.waypoints;
        SafeHerData.routes[0].distance = r1Road.distance;
        SafeHerData.routes[0].time = r1Road.time;
        if (r1Road.firstManeuver) SafeHerData.routes[0].firstManeuver = r1Road.firstManeuver;
        if (r1Road.steps) SafeHerData.routes[0].steps = r1Road.steps;
        updated = true;
      }
      if (r2Road && r2Road.waypoints && r2Road.waypoints.length > 5) {
        SafeHerData.routes[1].waypoints = r2Road.waypoints;
        SafeHerData.routes[1].distance = r2Road.distance;
        SafeHerData.routes[1].time = r2Road.time;
        if (r2Road.firstManeuver) SafeHerData.routes[1].firstManeuver = r2Road.firstManeuver;
        if (r2Road.steps) SafeHerData.routes[1].steps = r2Road.steps;
        updated = true;
      }
      if (r3Road && r3Road.waypoints && r3Road.waypoints.length > 5) {
        SafeHerData.routes[2].waypoints = r3Road.waypoints;
        SafeHerData.routes[2].distance = r3Road.distance;
        SafeHerData.routes[2].time = r3Road.time;
        if (r3Road.firstManeuver) SafeHerData.routes[2].firstManeuver = r3Road.firstManeuver;
        if (r3Road.steps) SafeHerData.routes[2].steps = r3Road.steps;
        updated = true;
      }

      if (updated) {
        this.renderRouteCards();
        if (this.maps.preview) {
          SafeHerMap.drawMultiRoutes(this.maps.preview, SafeHerData.routes, this.activeRoute.id, (id) => this.selectRoute(id, false));
        }
        if (this.currentScreen === 'navigation' && this.maps.nav) {
          SafeHerMap.drawRoute(this.maps.nav, this.activeRoute.waypoints, this.activeRoute.color, this.activeRoute.glowColor);
          this.updateNavigationHUD();
        }
        if (this.maps.recipient) {
          SafeHerMap.drawRoute(this.maps.recipient, this.activeRoute.waypoints, this.activeRoute.color, this.activeRoute.glowColor);
        }
        if (this.destinationMarkers.preview) {
          this.destinationMarkers.preview.setLatLng(targetDest.coords);
        }
        this.showToast(`🛣️ Routes aligned according to roads in the map! (${SafeHerData.routes[0].waypoints.length} road coordinates)`);
      }
    });
  },

  renderRouteCards() {
    ['r1', 'r2', 'r3'].forEach((id, idx) => {
      const route = SafeHerData.routes[idx];
      if (!route) return;

      const distEl = document.getElementById(`card-${id}-dist`);
      const timeEl = document.getElementById(`card-${id}-time`);
      const scoreEl = document.getElementById(`card-${id}-score`);
      const policeEl = document.getElementById(`card-${id}-police`);
      const hospEl = document.getElementById(`card-${id}-hospital`);
      const pharmEl = document.getElementById(`card-${id}-pharmacy`);
      const metroEl = document.getElementById(`card-${id}-metro`);

      if (distEl) distEl.innerText = route.distance;
      if (timeEl) timeEl.innerText = route.time;
      if (scoreEl) {
        scoreEl.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${id === 'r1' ? 'bg-emerald-500 animate-pulse' : id === 'r2' ? 'bg-sky-500' : 'bg-amber-500'}"></span> ${route.score}/100 Safety Score`;
      }
      if (policeEl) policeEl.innerText = `Police (${route.policeCount || 1})`;
      if (hospEl) hospEl.innerText = `Hospital (${route.hospitalCount || 1})`;
      if (pharmEl) pharmEl.innerText = `Pharmacy (${route.pharmacyCount || 2})`;
      if (metroEl) metroEl.innerText = `Metro (${route.metroCount || 0})`;
    });
  },

  setupAuthGateListeners() {
    // 1. Auth Tabs Switcher
    const tabLogin = document.getElementById('auth-tab-btn-login');
    const tabReg = document.getElementById('auth-tab-btn-register');
    const secLogin = document.getElementById('auth-section-login');
    const secReg = document.getElementById('auth-section-register');

    if (tabLogin && tabReg && secLogin && secReg) {
      tabLogin.addEventListener('click', () => {
        secLogin.classList.remove('hidden');
        secReg.classList.add('hidden');
        tabLogin.className = 'flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer bg-white text-slate-900 shadow-xs';
        tabReg.className = 'flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer text-slate-600 hover:text-slate-900';
      });

      tabReg.addEventListener('click', () => {
        secReg.classList.remove('hidden');
        secLogin.classList.add('hidden');
        tabReg.className = 'flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer bg-white text-slate-900 shadow-xs';
        tabLogin.className = 'flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer text-slate-600 hover:text-slate-900';
      });
    }

    // 2. Request Login Token
    const formLoginReq = document.getElementById('form-auth-login-request');
    if (formLoginReq) {
      formLoginReq.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('auth-login-email').value.trim();
        const btn = document.getElementById('btn-login-send-token');
        const origBtnText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-1">⏳</span> Dispatching Token via Live Email...';

        try {
          const res = await SafeHerData.sendAuthToken({ email, type: 'login' });
          this.pendingAuthEmail = email;
          this.pendingAuthType = 'login';

          document.getElementById('form-auth-login-request').classList.add('hidden');
          const verifyContainer = document.getElementById('auth-login-verify-container');
          verifyContainer.classList.remove('hidden');
          document.getElementById('auth-login-display-email').innerText = email;

          const devHint = document.getElementById('auth-login-dev-hint');
          if (res.token) {
            devHint.classList.remove('hidden');
            devHint.innerHTML = `<span>🔑 Security Token: <strong class="text-emerald-950 font-bold">${res.token}</strong></span> <button type="button" onclick="document.getElementById('auth-login-token').value='${res.token}';" class="ml-2 underline font-bold text-emerald-800 cursor-pointer">⚡ Auto-fill</button>`;
          }

          this.showToast(`📩 Verification token dispatched to ${email}`);
          const tokenInput = document.getElementById('auth-login-token');
          if (tokenInput) tokenInput.focus();
        } catch (err) {
          alert('Could not dispatch token: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origBtnText;
        }
      });
    }

    // 3. Verify Login Token
    const formLoginVerify = document.getElementById('form-auth-login-verify');
    if (formLoginVerify) {
      formLoginVerify.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = document.getElementById('auth-login-token').value.trim();
        const email = this.pendingAuthEmail || document.getElementById('auth-login-email').value.trim();
        const btn = document.getElementById('btn-login-verify-submit');
        const origBtnText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-1">⏳</span> Verifying Token...';

        try {
          const res = await SafeHerData.verifyAuthToken({ email, token });
          this.isAuthenticated = true;
          this.updateHeaderAuthUI(res.user);
          this.showToast(`🔓 Welcome back, ${res.user.name || 'User'}! SafeHer Route is unlocked.`);
          this.showScreen('home');
        } catch (err) {
          alert('Verification error: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origBtnText;
        }
      });
    }

    // 4. Change Email button in Login Verify
    const changeEmailBtn = document.getElementById('btn-login-change-email');
    if (changeEmailBtn) {
      changeEmailBtn.addEventListener('click', () => {
        document.getElementById('auth-login-verify-container').classList.add('hidden');
        document.getElementById('form-auth-login-request').classList.remove('hidden');
      });
    }

    // 5. Resend token link
    const resendLoginTokenBtn = document.getElementById('btn-login-resend-token');
    if (resendLoginTokenBtn) {
      resendLoginTokenBtn.addEventListener('click', async () => {
        const email = this.pendingAuthEmail || document.getElementById('auth-login-email').value.trim();
        const res = await SafeHerData.sendAuthToken({ email, type: 'login' });
        this.showToast('Fresh token sent to ' + email);
        if (res.token) {
          const devHint = document.getElementById('auth-login-dev-hint');
          devHint.innerHTML = `<span>🔑 Fresh Token: <strong>${res.token}</strong></span> <button type="button" onclick="document.getElementById('auth-login-token').value='${res.token}';" class="ml-2 underline font-bold cursor-pointer">⚡ Auto-fill</button>`;
        }
      });
    }

    // 6. Request Register Token
    const formRegReq = document.getElementById('form-auth-reg-request');
    if (formRegReq) {
      formRegReq.addEventListener('submit', async (e) => {
        e.preventDefault();
        const full_name = document.getElementById('auth-reg-name').value.trim();
        const email = document.getElementById('auth-reg-email').value.trim();
        const phone = document.getElementById('auth-reg-phone').value.trim();
        const btn = document.getElementById('btn-reg-send-token');
        const origBtnText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-1">⏳</span> Dispatching Token via Live Email...';

        try {
          const res = await SafeHerData.sendAuthToken({ email, type: 'register', full_name, phone });
          this.pendingAuthEmail = email;
          this.pendingAuthType = 'register';

          document.getElementById('form-auth-reg-request').classList.add('hidden');
          const verifyContainer = document.getElementById('auth-reg-verify-container');
          verifyContainer.classList.remove('hidden');
          document.getElementById('auth-reg-display-email').innerText = email;

          const devHint = document.getElementById('auth-reg-dev-hint');
          if (res.token) {
            devHint.classList.remove('hidden');
            devHint.innerHTML = `<span>🔑 Security Token: <strong class="text-emerald-950 font-bold">${res.token}</strong></span> <button type="button" onclick="document.getElementById('auth-reg-token').value='${res.token}';" class="ml-2 underline font-bold text-emerald-800 cursor-pointer">⚡ Auto-fill</button>`;
          }

          this.showToast(`📩 Registration token dispatched to ${email}`);
          const tokenInput = document.getElementById('auth-reg-token');
          if (tokenInput) tokenInput.focus();
        } catch (err) {
          alert('Could not dispatch token: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origBtnText;
        }
      });
    }

    // 7. Verify Register Token
    const formRegVerify = document.getElementById('form-auth-reg-verify');
    if (formRegVerify) {
      formRegVerify.addEventListener('submit', async (e) => {
        e.preventDefault();
        const token = document.getElementById('auth-reg-token').value.trim();
        const email = this.pendingAuthEmail || document.getElementById('auth-reg-email').value.trim();
        const btn = document.getElementById('btn-reg-verify-submit');
        const origBtnText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-1">⏳</span> Verifying...';

        try {
          const res = await SafeHerData.verifyAuthToken({ email, token });
          this.isAuthenticated = true;
          this.updateHeaderAuthUI(res.user);
          this.showToast(`🎉 Welcome to SafeHer Route, ${res.user.name || 'User'}!`);
          this.showScreen('home');
        } catch (err) {
          alert('Verification error: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origBtnText;
        }
      });
    }

    // 8. Back to details in register
    const backRegBtn = document.getElementById('btn-reg-change-details');
    if (backRegBtn) {
      backRegBtn.addEventListener('click', () => {
        document.getElementById('auth-reg-verify-container').classList.add('hidden');
        document.getElementById('form-auth-reg-request').classList.remove('hidden');
      });
    }

    // 9. Quick Demo buttons
    const quickPriya = document.getElementById('btn-quick-fill-priya');
    if (quickPriya) {
      quickPriya.addEventListener('click', () => {
        document.getElementById('auth-login-email').value = 'priya@email.com';
        document.getElementById('form-auth-login-request').dispatchEvent(new Event('submit'));
      });
    }

    const quickAdmin = document.getElementById('btn-quick-fill-admin');
    if (quickAdmin) {
      quickAdmin.addEventListener('click', () => {
        document.getElementById('auth-login-email').value = 'admin@safeher.org';
        document.getElementById('form-auth-login-request').dispatchEvent(new Event('submit'));
      });
    }

    // 10. Resend API Key Save
    const saveResendBtn = document.getElementById('btn-save-resend-key');
    if (saveResendBtn) {
      saveResendBtn.addEventListener('click', async () => {
        const input = document.getElementById('input-resend-api-key');
        const key = (input.value || '').trim();
        if (!key) {
          alert('Please enter a valid Resend API key (starts with re_).');
          return;
        }
        const res = await SafeHerData.setResendKey(key);
        if (res.success) {
          this.showToast('✅ Resend API key configured! Live emails active.');
          this.checkResendConfig();
        } else {
          alert('Error: ' + res.error);
        }
      });
    }

    // 11. Header Logout Button
    const logoutBtn = document.getElementById('btn-header-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to sign out of SafeHer Route?')) {
          SafeHerData.logout();
          this.isAuthenticated = false;
          this.updateHeaderAuthUI(null);
          this.showToast('👋 You have been logged out.');
          this.showScreen('auth');
        }
      });
    }

    // Header Auth Button
    const headerAuthBtn = document.getElementById('btn-header-auth');
    if (headerAuthBtn) {
      headerAuthBtn.addEventListener('click', () => {
        if (!this.isAuthenticated) {
          this.showScreen('auth');
        } else {
          this.showScreen('profile');
        }
      });
    }
  },

  async checkResendConfig() {
    const statusPill = document.getElementById('resend-status-pill');
    if (!statusPill) return;
    const res = await SafeHerData.checkResendStatus();
    if (res.configured) {
      statusPill.innerText = res.provider === 'smtp' ? '🟢 Gmail SMTP Connected' : '🟢 Live Email Connected';
      statusPill.className = 'ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800';
    } else {
      statusPill.innerText = '⚠️ Simulated / Key Not Set';
      statusPill.className = 'ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800';
    }
  },

  renderRouteCheckpoints(r, filterCat = null) {
    const titleEl = document.getElementById('checkpoints-panel-title');
    const descEl = document.getElementById('checkpoints-panel-desc');
    const scoreEl = document.getElementById('checkpoints-panel-score');
    const gridEl = document.getElementById('checkpoints-items-grid');
    if (!gridEl) return;

    if (titleEl) {
      titleEl.innerText = `${r.name} - Corridor Facilities & Checkpoints (${r.checkpoints ? r.checkpoints.length : 0})`;
    }
    if (descEl) {
      descEl.innerText = `${r.tagline}. Verified with active CCTV surveillance (${r.cctvCount} cameras) and street illumination (${r.lighting}).`;
    }
    if (scoreEl) {
      let badgeBg = 'bg-emerald-100 text-emerald-800 border-emerald-200';
      if (r.id === 'r2') badgeBg = 'bg-blue-100 text-blue-800 border-blue-200';
      if (r.id === 'r3') badgeBg = 'bg-amber-100 text-amber-800 border-amber-200';
      scoreEl.className = `px-3 py-1 rounded-full text-xs font-bold border ${badgeBg}`;
      scoreEl.innerText = `${r.score}/100 Safety Score Verified`;
    }

    let items = r.checkpoints || [];
    if (filterCat && filterCat !== 'All') {
      const matchCat = filterCat.toLowerCase();
      items = items.filter(cp => cp.category.toLowerCase().includes(matchCat));
    }

    if (items.length === 0) {
      gridEl.innerHTML = `
        <div class="col-span-full p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-500 text-xs">
          No checkpoints found matching category "${filterCat}" on this route. Click another category or select all.
        </div>
      `;
      return;
    }

    gridEl.innerHTML = items.map(cp => {
      let icon = '📍';
      let catColor = 'bg-slate-100 text-slate-800';
      const c = cp.category.toLowerCase();
      if (c.includes('police')) { icon = '👮‍♀️'; catColor = 'bg-emerald-100 text-emerald-800 border-emerald-200'; }
      else if (c.includes('hospital') || c.includes('clinic')) { icon = '🏥'; catColor = 'bg-rose-100 text-rose-800 border-rose-200'; }
      else if (c.includes('pharmacy')) { icon = '💊'; catColor = 'bg-teal-100 text-teal-800 border-teal-200'; }
      else if (c.includes('metro') || c.includes('railway')) { icon = '🚇'; catColor = 'bg-purple-100 text-purple-800 border-purple-200'; }
      else if (c.includes('petrol') || c.includes('fuel')) { icon = '⛽'; catColor = 'bg-amber-100 text-amber-800 border-amber-200'; }

      return `
        <div class="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex flex-col justify-between hover:border-slate-300 transition">
          <div>
            <div class="flex items-center justify-between gap-1 mb-2">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${catColor}">
                <span>${icon}</span>
                <span>${cp.category}</span>
              </span>
              ${cp.is247 ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">24/7 OPEN</span>' : '<span class="text-[9px] font-semibold text-slate-400">Regular</span>'}
            </div>
            <h4 class="text-xs font-bold text-slate-900 leading-snug line-clamp-1">${cp.name}</h4>
            <div class="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
              <span>📍 Distance: <strong class="text-slate-700">${cp.distance}</strong></span>
              ${cp.phone ? `<a href="tel:${cp.phone}" class="text-emerald-700 font-semibold hover:underline flex items-center gap-0.5">📞 ${cp.phone}</a>` : ''}
            </div>
          </div>
          <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <button type="button" onclick="SafeHerApp.focusRouteCheckpoint(${cp.lat}, ${cp.lng}, '${cp.name.replace(/'/g, "\\'")}', '${icon}')" class="text-[11px] font-semibold text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer">
              <span>🔍 Focus on Map</span>
            </button>
            <button type="button" onclick="SafeHerApp.navigateToFacility('${cp.name.replace(/'/g, "\\'")}')" class="text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer">
              Directions
            </button>
          </div>
        </div>
      `;
    }).join('');
  },

  focusRouteCheckpoint(lat, lng, name, icon) {
    if (this.maps.preview) {
      this.maps.preview.setView([lat, lng], 16, { animate: true });
      L.popup()
        .setLatLng([lat, lng])
        .setContent(`<div class="p-2 font-sans font-bold text-xs">${icon} ${name}</div>`)
        .openOn(this.maps.preview);
    }
    const mapContainer = document.getElementById('routes-preview-container');
    if (mapContainer) {
      mapContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  },

  updateNavigationHUD() {
    const r = this.activeRoute || SafeHerData.routes[0];
    const destName = (this.searchedDestination && this.searchedDestination.name) || 'Central Street Hub';

    const turnEl = document.getElementById('nav-turn-instruction');
    const distEl = document.getElementById('nav-turn-distance');
    const nameEl = document.getElementById('nav-route-name');
    const taglineEl = document.getElementById('nav-route-tagline');
    const scoreEl = document.getElementById('nav-route-score');
    const badgeEl = document.getElementById('nav-route-score-badge');
    const metricsEl = document.getElementById('nav-route-metrics');
    const lightingEl = document.getElementById('nav-route-lighting');
    const cctvEl = document.getElementById('nav-route-cctv');
    const iconEl = document.getElementById('nav-route-icon');
    const destNameEl = document.getElementById('nav-destination-name');
    const destBadgeEl = document.getElementById('nav-destination-badge');

    if (destNameEl) destNameEl.innerText = destName;
    if (destBadgeEl) destBadgeEl.innerText = `🏁 ${destName}`;

    if (turnEl && r.firstManeuver) {
      turnEl.innerText = r.firstManeuver.text;
    }
    if (distEl && r.firstManeuver) distEl.innerText = r.firstManeuver.distance;
    if (nameEl) nameEl.innerText = r.name;
    if (taglineEl) taglineEl.innerText = r.tagline;
    if (scoreEl) scoreEl.innerText = `${r.score}/100`;
    if (metricsEl) metricsEl.innerText = `${r.distance} • ${r.time}`;
    if (lightingEl) lightingEl.innerText = r.lighting;
    if (cctvEl) cctvEl.innerText = `${r.cctvCount || 10} cameras`;

    if (badgeEl && iconEl) {
      if (r.id === 'r1') {
        badgeEl.className = 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-xs sm:text-sm px-3 py-1 rounded-full flex items-center shrink-0';
        iconEl.className = 'w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0';
      } else if (r.id === 'r2') {
        badgeEl.className = 'bg-blue-50 text-blue-800 border border-blue-200 font-semibold text-xs sm:text-sm px-3 py-1 rounded-full flex items-center shrink-0';
        iconEl.className = 'w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0';
      } else if (r.id === 'r3') {
        badgeEl.className = 'bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-xs sm:text-sm px-3 py-1 rounded-full flex items-center shrink-0';
        iconEl.className = 'w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0';
      }
    }
  },

  toggleGpsSimulation() {
    const btn = document.getElementById('btn-sim-gps');
    this.isSimulatingGps = !this.isSimulatingGps;

    if (this.isSimulatingGps) {
      if (btn) btn.innerHTML = '<span>⏹ Stop GPS Walk</span>';
      this.gpsInterval = setInterval(() => {
        const waypoints = this.activeRoute.waypoints;
        this.gpsStep = (this.gpsStep + 1) % waypoints.length;
        const [lat, lng] = waypoints[this.gpsStep];
        this.updateUserLiveGps(lat, lng, 12, false);

        if (this.maps.home && this.currentScreen === 'home') this.maps.home.panTo([lat, lng]);
        if (this.maps.nav && this.currentScreen === 'navigation') this.maps.nav.panTo([lat, lng]);
        if (this.maps.recipient) this.maps.recipient.panTo([lat, lng]);

        // Turn instruction update
        const turnDistEl = document.getElementById('nav-turn-distance');
        if (turnDistEl) {
          const meters = Math.max(30, 200 - this.gpsStep * 30);
          turnDistEl.innerText = `${meters} m`;
          if (meters === 140) {
            const maneuverText = (this.activeRoute && this.activeRoute.firstManeuver) ? this.activeRoute.firstManeuver.text : 'turn onto safe corridor';
            this.speakInstruction(`In 140 meters, ${maneuverText}`);
          }
        }
      }, 3000);
    } else {
      if (btn) btn.innerHTML = '<span>▶ Simulate GPS Move</span>';
      clearInterval(this.gpsInterval);
    }
  },

  // ==========================================
  // SOS EMERGENCY & WHATSAPP DISPATCH LOGIC
  // ==========================================
  triggerSosDistress() {
    const sosModal = document.getElementById('modal-sos-distress');
    if (sosModal) {
      sosModal.style.display = 'flex';
      this.startSosCountdown();
    }
  },

  closeSosDistressModal() {
    this.stopSosCountdown();
    this.stopSiren();
    const sosModal = document.getElementById('modal-sos-distress');
    if (sosModal) sosModal.style.display = 'none';
  },

  startSosCountdown() {
    let count = 3;
    const countEl = document.getElementById('sos-countdown-number');
    const statusEl = document.getElementById('sos-modal-pre-dispatch');
    const dispatchedEl = document.getElementById('sos-modal-dispatched');

    if (statusEl) statusEl.style.display = 'block';
    if (dispatchedEl) dispatchedEl.style.display = 'none';

    this.playSirenBeep();

    this.sosCountdownInterval = setInterval(() => {
      count -= 1;
      if (countEl) countEl.innerText = count;
      this.playSirenBeep();

      if (count <= 0) {
        clearInterval(this.sosCountdownInterval);
        this.triggerSosDispatch();
      }
    }, 1000);
  },

  stopSosCountdown() {
    if (this.sosCountdownInterval) {
      clearInterval(this.sosCountdownInterval);
      this.sosCountdownInterval = null;
    }
  },

  generateSosWhatsappMessage() {
    const lat = Number(this.userPosition[0]).toFixed(5);
    const lng = Number(this.userPosition[1]).toFixed(5);
    const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
    const liveTrackingUrl = `${window.location.origin}/#recipient1`;
    const battery = (SafeHerData.profile && SafeHerData.profile.battery) || this.batteryLevel || 72;
    const userName = (SafeHerData.profile && SafeHerData.profile.name) || 'Priya';
    const destName = (this.searchedDestination && this.searchedDestination.name) || 'Central Street Hub';
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    return `🚨 *EMERGENCY SOS ALERT from SafeHer!* 🚨\n\nHelp! I feel unsafe and have triggered an emergency SOS alert.\n\n👤 *User:* ${userName}\n📍 *Live GPS Coordinates:* ${lat}, ${lng}\n🎯 *Destination Route:* ${destName}\n🗺️ *Google Maps Live Pin:*\n${mapsUrl}\n\n🔗 *SafeHer Real-Time Tracking Link:*\n${liveTrackingUrl}\n\n🔋 *Battery:* ${battery}%\n⏰ *Time:* ${timeStr}\n\n⚠️ *Please send help or contact local police (112) immediately!*`;
  },

  async triggerSosDispatch() {
    this.stopSosCountdown();
    const sosModal = document.getElementById('modal-sos-distress');
    if (sosModal) sosModal.style.display = 'flex';

    const statusEl = document.getElementById('sos-modal-pre-dispatch');
    const dispatchedEl = document.getElementById('sos-modal-dispatched');

    if (statusEl) statusEl.style.display = 'none';
    if (dispatchedEl) dispatchedEl.style.display = 'block';

    const lat = Number(this.userPosition[0]).toFixed(5);
    const lng = Number(this.userPosition[1]).toFixed(5);
    const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
    const sosMessage = this.generateSosWhatsappMessage();
    const encodedMessage = encodeURIComponent(sosMessage);

    // Update Dispatched Modal Coordinates Box
    const coordsEl = document.getElementById('sos-dispatched-coords');
    const mapsLinkEl = document.getElementById('sos-google-maps-link');
    if (coordsEl) coordsEl.innerText = `${lat}° N, ${lng}° E`;
    if (mapsLinkEl) mapsLinkEl.href = mapsUrl;

    // Get trusted emergency contacts
    const activeContacts = (SafeHerData.contacts || []).filter(c => c.active !== false);
    const primaryContact = activeContacts[0] || (SafeHerData.contacts && SafeHerData.contacts[0]);

    // Update Primary WhatsApp Trigger Button
    const primaryBtn = document.getElementById('sos-whatsapp-primary-btn');
    const primaryBtnText = document.getElementById('sos-whatsapp-btn-text');
    let primaryWhatsappUrl = `https://api.whatsapp.com/send?text=${encodedMessage}`;
    if (primaryContact && primaryContact.phone) {
      const cleanPhone = primaryContact.phone.replace(/[^0-9]/g, '');
      primaryWhatsappUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`;
      if (primaryBtnText) primaryBtnText.innerText = `Send WhatsApp Alert to ${primaryContact.name} (${primaryContact.phone})`;
    } else {
      if (primaryBtnText) primaryBtnText.innerText = 'Send WhatsApp Emergency Broadcast to Contacts';
    }
    if (primaryBtn) primaryBtn.href = primaryWhatsappUrl;

    // Populate Per-Contact WhatsApp List
    const contactsListEl = document.getElementById('sos-contacts-whatsapp-list');
    if (contactsListEl && SafeHerData.contacts) {
      contactsListEl.innerHTML = SafeHerData.contacts.map(c => {
        const cleanPhone = c.phone.replace(/[^0-9]/g, '');
        const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`;
        return `
          <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div class="flex items-center gap-2.5">
              <img src="${c.avatar || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80'}" class="w-8 h-8 rounded-full object-cover ring-1 ring-slate-300" alt="${c.name}">
              <div>
                <p class="text-xs font-bold text-slate-900 leading-tight">${c.name} <span class="text-[10px] font-normal text-slate-500">(${c.relationship})</span></p>
                <p class="text-[11px] font-mono text-slate-600">${c.phone}</p>
              </div>
            </div>
            <a href="${waUrl}" target="_blank" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition">
              <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z"/></svg>
              <span>WhatsApp</span>
            </a>
          </div>
        `;
      }).join('');
    }

    // Set Copy Message Handler
    const copyBtn = document.getElementById('btn-copy-sos-msg');
    if (copyBtn) {
      copyBtn.onclick = () => {
        navigator.clipboard.writeText(sosMessage).then(() => {
          this.showToast('📋 SOS message & coordinates copied to clipboard!');
        }).catch(() => {
          this.showToast('📍 Coordinates: ' + lat + ', ' + lng);
        });
      };
    }

    // Automatically trigger WhatsApp in background/tab for primary contact
    try {
      window.open(primaryWhatsappUrl, '_blank');
    } catch (e) {
      console.warn('Popup blocked, WhatsApp link ready in modal:', e);
    }

    // Voice & Audio Alert
    this.speakInstruction("Emergency distress alert triggered! Live GPS coordinates dispatched to emergency contacts via WhatsApp and Police.");
    this.playContinuousSiren(5);

    // Backend & Supabase dispatch
    await SafeHerData.triggerSOS({
      lat: Number(lat),
      lng: Number(lng),
      location: 'Anna Nagar, Chennai'
    });

    this.showToast('🚨 SOS broadcasted with live coordinates to emergency contacts!');
  },

  playSirenBeep() {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(850, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1400, this.audioCtx.currentTime + 0.25);

      gain.gain.setValueAtTime(0.12, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.25);
    } catch (e) {}
  },

  playContinuousSiren(durationSec = 5) {
    try {
      if (!this.audioCtx) {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();

      const startTime = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sawtooth';
      for (let i = 0; i < durationSec * 2; i++) {
        osc.frequency.setValueAtTime(650, startTime + i * 0.5);
        osc.frequency.linearRampToValueAtTime(1150, startTime + i * 0.5 + 0.25);
        osc.frequency.linearRampToValueAtTime(650, startTime + i * 0.5 + 0.5);
      }

      gain.gain.setValueAtTime(0.18, startTime);
      gain.gain.setValueAtTime(0.18, startTime + durationSec - 0.4);
      gain.gain.linearRampToValueAtTime(0.01, startTime + durationSec);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(startTime);
      osc.stop(startTime + durationSec);
      this.currentSirenOsc = osc;
    } catch (e) {}
  },

  stopSiren() {
    if (this.currentSirenOsc) {
      try { this.currentSirenOsc.stop(); } catch (e) {}
      this.currentSirenOsc = null;
    }
  },

  renderAlerts(category) {
    const listEl = document.getElementById('alerts-feed-list');
    if (!listEl) return;

    const items = category === 'All'
      ? SafeHerData.alerts
      : SafeHerData.alerts.filter(a => a.category.toLowerCase() === category.toLowerCase());

    listEl.innerHTML = items.map(a => {
      const isHigh = a.risk === 'High Risk';
      const isMed = a.risk === 'Medium Risk';

      return `
        <article class="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 custom-shadow-card flex items-center justify-between hover:border-slate-300 transition-shadow">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
              isHigh ? 'bg-red-50 text-red-500 border-red-100' : isMed ? 'bg-amber-50 text-amber-500 border-amber-100' : 'bg-emerald-50 text-emerald-600 border-emerald-100'
            }">
              <svg class="w-6 h-6 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
            </div>
            <div>
              <h2 class="text-base font-semibold text-slate-900 leading-tight">${a.title}</h2>
              <div class="flex flex-wrap items-center gap-y-1 gap-x-2 mt-1 text-xs sm:text-sm text-slate-500">
                <span class="font-medium text-slate-600">${a.location}</span>
                <span class="text-slate-300">•</span>
                <span>${a.timeAgo}</span>
                <span class="text-slate-300">•</span>
                <span class="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path></svg>
                  Verified
                </span>
              </div>
            </div>
          </div>
          <span class="px-3.5 py-1 text-xs font-semibold rounded-full border ${
            isHigh ? 'bg-red-50 text-red-600 border-red-200' : isMed ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }">
            ${a.risk}
          </span>
        </article>
      `;
    }).join('');
  },

  renderFacilities(category = 'All', search = '') {
    const listEl = document.getElementById('facilities-feed-list');
    if (!listEl) return;

    let items = SafeHerData.facilities || [];
    if (category && category !== 'All') {
      items = items.filter(f => this.matchFacilityCategory(f.category, category));
    }

    if (search) {
      const q = search.toLowerCase();
      items = items.filter(f => (f.name && f.name.toLowerCase().includes(q)) || (f.address && f.address.toLowerCase().includes(q)));
    }

    // Dynamic distance calculation from user's live GPS coordinates
    const uLat = (this.userPosition && typeof this.userPosition[0] === 'number') ? this.userPosition[0] : 13.0848;
    const uLng = (this.userPosition && typeof this.userPosition[1] === 'number') ? this.userPosition[1] : 80.2140;

    items.forEach(f => {
      if (typeof f.lat === 'number' && typeof f.lng === 'number') {
        f._liveDistance = this.calculateDistanceKm(uLat, uLng, f.lat, f.lng);
      } else {
        f._liveDistance = parseFloat(f.distance || f.distance_km || 1.0);
      }
    });

    // Sort by proximity ascending: closest to user current location first
    items.sort((a, b) => (a._liveDistance || 0) - (b._liveDistance || 0));

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <p class="text-sm font-semibold text-slate-600">No facilities found in this category.</p>
          <p class="text-xs text-slate-400 mt-1">Try selecting 'All' or searching a different term.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = items.map(f => {
      const isSelected = this.activeFacilityRouteId === f.id;
      const distStr = typeof f._liveDistance === 'number' ? f._liveDistance.toFixed(1) : (f.distance || 1.0);
      return `
      <article onclick="SafeHerApp.focusFacility('${f.id}', true)" class="p-4 rounded-xl border ${isSelected ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20' : 'border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/20 bg-white'} transition cursor-pointer">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-1.5 mb-1">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">${f.category}</span>
              ${(f.isOpen24 || f.is_open_24_7) ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">24/7 OPEN</span>' : ''}
              ${isSelected ? '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white">ACTIVE ROUTE</span>' : ''}
            </div>
            <h3 class="font-bold text-slate-900 text-sm leading-snug">${f.name}</h3>
            <p class="text-xs text-slate-500 mt-0.5">${f.address}</p>
          </div>
          <span class="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            ${distStr} km
          </span>
        </div>
        <div class="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs">
          <div class="flex items-center gap-1.5 text-slate-500">
            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>${(f.isOpen24 || f.is_open_24_7) ? 'Open 24/7' : 'Standard'} • ★ ${f.rating || 4.5}</span>
          </div>
          <div class="flex items-center gap-2">
            ${f.phone ? `<a href="tel:${f.phone}" onclick="event.stopPropagation()" class="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold">📞 Call</a>` : ''}
            <button type="button" onclick="event.stopPropagation(); SafeHerApp.focusFacility('${f.id}', true)" class="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold cursor-pointer shadow-2xs">Show Route</button>
            <button type="button" onclick="event.stopPropagation(); SafeHerApp.navigateToFacility('${f.id}', ${f.lat}, ${f.lng})" class="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer shadow-xs">Directions</button>
          </div>
        </div>
      </article>
    `;
    }).join('');
  },

  focusFacility(facilityId, drawRoute = true) {
    const f = SafeHerData.facilities.find(item => item.id === facilityId);
    if (!f) return;

    this.activeFacilityRouteId = facilityId;

    if (this.maps.facilities) {
      if (drawRoute) {
        // Draw route from user position to facility
        const uLat = (this.userPosition && typeof this.userPosition[0] === 'number') ? this.userPosition[0] : 13.0848;
        const uLng = (this.userPosition && typeof this.userPosition[1] === 'number') ? this.userPosition[1] : 80.2140;
        const distKm = this.calculateDistanceKm(uLat, uLng, f.lat, f.lng);
        const etaMins = Math.max(1, Math.round(distKm / 0.4 * 3));

        // Update banner
        const banner = document.getElementById('facilities-route-banner');
        const nameEl = document.getElementById('facilities-route-name');
        const statsEl = document.getElementById('facilities-route-stats');
        const startNavBtn = document.getElementById('btn-facilities-start-nav');
        const viewRoutesBtn = document.getElementById('btn-facilities-view-routes');

        if (nameEl) nameEl.innerText = f.name;
        if (statsEl) statsEl.innerText = `${distKm.toFixed(1)} km from your current location • ~${etaMins} mins`;

        if (startNavBtn) {
          startNavBtn.onclick = () => {
            this.navigateToFacility(f.id, f.lat, f.lng);
          };
        }
        if (viewRoutesBtn) {
          viewRoutesBtn.onclick = () => {
            this.navigateToFacility(f.id, f.lat, f.lng);
          };
        }

        if (banner) banner.classList.remove('hidden');

        // Draw instant road waypoints from user live position to facility
        const waypoints = this.generateRoadNetworkWaypoints([uLat, uLng], [f.lat, f.lng], 'safe');
        SafeHerMap.drawRoute(this.maps.facilities, waypoints, '#059669', '#6ee7b7');

        // Fit map bounds to encompass user live location and facility
        const bounds = L.latLngBounds([[uLat, uLng], [f.lat, f.lng]]);
        this.maps.facilities.fitBounds(bounds, { padding: [60, 60], maxZoom: 16 });

        // Asynchronously snap to exact OpenStreetMap road corridors
        this.fetchLiveRoadRoutes([uLat, uLng], [f.lat, f.lng], f.name).then(roads => {
          if (this.activeFacilityRouteId === facilityId && roads && roads.r1Road && roads.r1Road.waypoints && roads.r1Road.waypoints.length > 3) {
            SafeHerMap.drawRoute(this.maps.facilities, roads.r1Road.waypoints, '#059669', '#6ee7b7');
          }
        }).catch(() => {});
      } else {
        this.maps.facilities.setView([f.lat, f.lng], 16, { animate: true });
      }

      if (this.facilityLayerGroup) {
        this.facilityLayerGroup.eachLayer(layer => {
          const pos = layer.getLatLng ? layer.getLatLng() : null;
          if (pos && Math.abs(pos.lat - f.lat) < 0.0001 && Math.abs(pos.lng - f.lng) < 0.0001) {
            layer.openPopup();
          }
        });
      }
    }

    // Refresh facilities list to show active route badge
    const searchInput = document.getElementById('input-facility-search');
    this.renderFacilities(this.activeFacilityCat || 'All', searchInput ? searchInput.value : '');
  },

  clearFacilityRoute() {
    this.activeFacilityRouteId = null;
    if (this.maps.facilities) {
      SafeHerMap.clearRoute(this.maps.facilities);
      this.maps.facilities.setView(this.userPosition, 15, { animate: true });
    }
    const banner = document.getElementById('facilities-route-banner');
    if (banner) banner.classList.add('hidden');
    const searchInput = document.getElementById('input-facility-search');
    this.renderFacilities(this.activeFacilityCat || 'All', searchInput ? searchInput.value : '');
    this.showToast('Route cleared. Centered to your live GPS position.');
  },

  navigateToFacility(facilityIdOrName, fallbackLat = null, fallbackLng = null) {
    let target = null;
    if (SafeHerData && Array.isArray(SafeHerData.facilities)) {
      target = SafeHerData.facilities.find(f =>
        f.id === facilityIdOrName ||
        (f.name && f.name.toLowerCase() === String(facilityIdOrName).toLowerCase())
      );
      if (!target && typeof facilityIdOrName === 'string') {
        const clean = facilityIdOrName.toLowerCase();
        target = SafeHerData.facilities.find(f =>
          f.name && (f.name.toLowerCase().includes(clean) || clean.includes(f.name.toLowerCase()))
        );
      }
    }

    const destName = target ? target.name : String(facilityIdOrName);
    let coords = target ? [target.lat, target.lng] : null;
    if (!coords && fallbackLat != null && fallbackLng != null) {
      coords = [Number(fallbackLat), Number(fallbackLng)];
    }
    if (!coords) {
      const resolved = this.resolveDestinationLocation(destName);
      coords = resolved.coords;
    }

    // Set destination with exact coordinates, update inputs, badges, markers, and calculate road routes
    this.setDestination(destName, coords, true);

    // Switch to Route Options screen
    this.showScreen('routes');

    // Pan map to fit route
    setTimeout(() => {
      if (this.maps.preview && coords) {
        this.maps.preview.invalidateSize();
        const bounds = L.latLngBounds([this.userPosition, coords]);
        this.maps.preview.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      }
    }, 250);

    this.showToast(`🎯 Routing to ${destName} via real road corridors`);
  },

  renderContacts() {
    const listEl = document.getElementById('contacts-list-container');
    const modalListEl = document.getElementById('modal-contacts-list-container');
    const countBadge = document.getElementById('contacts-count-badge');
    const modalCounter = document.getElementById('modal-contacts-counter');
    const profileBadge = document.getElementById('profile-contacts-badge');
    const profileSummary = document.getElementById('profile-contacts-summary');

    const total = SafeHerData.contacts.length;
    const activeCount = SafeHerData.contacts.filter(c => c.active !== false && c.is_active !== false).length;

    if (countBadge) countBadge.innerText = `${activeCount} / ${total} Active (Max 5)`;
    if (modalCounter) modalCounter.innerText = `${total} of 5 slots configured (${activeCount} active for SOS)`;
    if (profileBadge) profileBadge.innerText = `${total}/5 Active`;
    if (profileSummary) profileSummary.innerText = `${total} of 5 contacts configured • Instant SOS alert`;

    const buildContactCard = (c) => `
      <div class="p-3.5 sm:p-4 rounded-2xl border ${c.active !== false ? 'border-emerald-200 bg-white' : 'border-slate-200 bg-slate-50/70'} shadow-2xs hover:shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-full ${c.active !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'} font-black flex items-center justify-center text-sm shrink-0 border border-slate-200 overflow-hidden shadow-2xs">
            ${c.avatar ? `<img src="${c.avatar}" alt="${c.name}" class="w-full h-full object-cover">` : c.name.charAt(0)}
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-slate-900 text-sm">${c.name}</span>
              <span class="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">${c.relationship || 'Family'}</span>
            </div>
            <div class="text-xs text-slate-500 font-mono mt-0.5">${c.phone}</div>
            <div class="flex items-center gap-2 mt-1">
              <button type="button" data-toggle-contact="${c.id}" class="text-[10px] font-semibold px-2 py-0.5 rounded-full border transition cursor-pointer ${c.active !== false ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-slate-200 text-slate-600 border-slate-300'}">
                ${c.active !== false ? '● SOS Active' : '○ SOS Paused'}
              </button>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 self-end sm:self-center">
          <a href="tel:${c.phone}" class="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition shadow-2xs" title="Call Contact">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"></path></svg>
          </a>
          <a href="https://wa.me/${c.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`🚨 SafeHer Emergency Alert from ${SafeHerData.profile.name || 'Priya'}!\n📍 Current Live GPS Coordinates: ${this.userPosition[0].toFixed(5)}, ${this.userPosition[1].toFixed(5)}\n🗺️ Live Google Maps Pin: https://maps.google.com/?q=${this.userPosition[0].toFixed(5)},${this.userPosition[1].toFixed(5)}\n🔋 Battery: ${this.batteryLevel}%\n⏰ Time: ${new Date().toLocaleTimeString()}`)}" target="_blank" class="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition shadow-2xs" title="WhatsApp Message with Live Coordinates">
            <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z"/></svg>
          </a>
          <a href="sms:${c.phone}?body=SafeHer Route Live Alert: I am traveling safely." class="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition shadow-2xs" title="SMS">
            <svg class="w-4 h-4 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
          </a>
          <button type="button" data-delete-contact="${c.id}" class="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 transition shadow-2xs cursor-pointer" title="Delete Trusted Contact">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" stroke-linecap="round" stroke-linejoin="round"></path></svg>
          </button>
        </div>
      </div>
    `;

    if (SafeHerData.contacts.length === 0) {
      const emptyHtml = `<div class="p-8 text-center text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl"><p class="text-sm font-semibold text-slate-600">No trusted contacts added yet.</p><p class="text-xs mt-1 text-slate-400">Add up to 5 contacts to receive automatic SOS alerts & live tracking updates.</p></div>`;
      if (listEl) listEl.innerHTML = emptyHtml;
      if (modalListEl) modalListEl.innerHTML = emptyHtml;
      return;
    }

    const html = SafeHerData.contacts.map(c => buildContactCard(c)).join('');
    if (listEl) listEl.innerHTML = html;
    if (modalListEl) modalListEl.innerHTML = html;

    // Attach Delete and Toggle listeners
    document.querySelectorAll('[data-delete-contact]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const cid = btn.getAttribute('data-delete-contact');
        const c = SafeHerData.contacts.find(item => item.id === cid);
        const cname = c ? c.name : 'this contact';
        if (confirm(`Remove ${cname} from your trusted emergency contacts?`)) {
          await SafeHerData.deleteContact(cid);
          this.renderContacts();
          this.renderProfile();
          this.showToast(`Removed ${cname} from trusted contacts.`);
        }
      };
    });

    document.querySelectorAll('[data-toggle-contact]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const cid = btn.getAttribute('data-toggle-contact');
        await SafeHerData.toggleContactActive(cid);
        this.renderContacts();
        this.renderProfile();
      };
    });
  },

  renderProfile() {
    const p = SafeHerData.profile;
    const nameEl = document.getElementById('profile-display-name');
    const emailEl = document.getElementById('profile-display-email');
    const phoneEl = document.getElementById('profile-display-phone');
    const headerUserEl = document.getElementById('header-user-label');
    const notesEl = document.getElementById('profile-display-notes');
    const homeEl = document.getElementById('profile-display-home');
    const avatarEl = document.getElementById('profile-display-avatar');
    const editPreviewEl = document.getElementById('edit-profile-avatar-preview');
    const headerAvatar = document.getElementById('header-user-avatar');
    const headerIcon = document.getElementById('header-user-icon');

    const av = p.avatar || p.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80';

    if (nameEl) nameEl.innerText = p.name || p.full_name || 'Priya';
    if (emailEl) emailEl.innerText = p.email || 'priya@email.com';
    if (phoneEl) phoneEl.innerText = p.phone || '+91 98765 43210';
    if (headerUserEl) headerUserEl.innerText = p.name || p.full_name || 'Priya';
    if (notesEl) notesEl.innerText = p.emergencyNotes || p.emergency_notes || 'Asthma patient, blood group O+';
    if (homeEl) homeEl.innerText = (p.homeAddress || p.home_address || 'Anna Nagar, Chennai').split(',')[0];
    if (avatarEl) avatarEl.src = av;
    if (editPreviewEl) editPreviewEl.src = av;
    if (headerAvatar) {
      headerAvatar.src = av;
      headerAvatar.classList.remove('hidden');
      if (headerIcon) headerIcon.classList.add('hidden');
    }

    // Update contacts summary in profile card
    const profileBadge = document.getElementById('profile-contacts-badge');
    const profileSummary = document.getElementById('profile-contacts-summary');
    if (profileBadge) profileBadge.innerText = `${SafeHerData.contacts.length}/5 Active`;
    if (profileSummary) profileSummary.innerText = `${SafeHerData.contacts.length} of 5 contacts configured • Instant SOS alert`;
  },

  async setProfileAvatar(avatarUrl) {
    if (!avatarUrl) return;
    try {
      await SafeHerData.updateProfile({ avatar: avatarUrl, avatar_url: avatarUrl });
      this.renderProfile();
      this.showToast('📸 Profile picture updated successfully!');
    } catch (err) {
      console.error('Failed to update avatar:', err);
      this.showToast('Failed to update profile picture', 'error');
    }
  },

  showToast(message, type = 'success') {
    let toast = document.getElementById('safeher-floating-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'safeher-floating-toast';
      document.body.appendChild(toast);
    }
    toast.className = `fixed bottom-24 sm:bottom-12 right-4 sm:right-8 z-50 px-5 py-3 rounded-2xl shadow-xl text-xs sm:text-sm font-bold text-white transition-all transform duration-200 ${type === 'error' ? 'bg-rose-600 border border-rose-700' : 'bg-emerald-700 border border-emerald-800'}`;
    toast.innerText = message;
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
    toast.style.pointerEvents = 'auto';

    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(16px)';
      toast.style.pointerEvents = 'none';
    }, 3500);
  }
};

// Auto initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  SafeHerApp.init();
});

window.SafeHerApp = SafeHerApp;
