import React, { useState, useEffect, useRef } from 'react';
import {
  ScreenType,
  RouteOption,
  CommunityAlert,
  Facility,
  TrustedContact,
  UserProfile,
  LiveSession
} from './types';
import { api } from './services/api';
import { socket } from './services/socket';

import { Navbar } from './components/Navbar';
import { SimulationBar } from './components/SimulationBar';
import { ReportIncidentModal } from './components/ReportIncidentModal';
import { AddContactModal } from './components/AddContactModal';
import { EditProfileModal } from './components/EditProfileModal';
import { SOSDistressModal } from './components/SOSDistressModal';

import { LandingPage } from './screens/LandingPage';
import { IntroScreen } from './screens/IntroScreen';
import { HomeMap } from './screens/HomeMap';
import { RouteOptions } from './screens/RouteOptions';
import { LiveNavigation } from './screens/LiveNavigation';
import { ShareLiveLocation } from './screens/ShareLiveLocation';
import { LiveLocationRecipient } from './screens/LiveLocationRecipient';
import { CommunityAlerts } from './screens/CommunityAlerts';
import { NearbyFacilities } from './screens/NearbyFacilities';
import { SOSCenter } from './screens/SOSCenter';
import { ProfileSettings } from './screens/ProfileSettings';
import { AdminDashboard } from './screens/AdminDashboard';
import { AuthScreen } from './screens/AuthScreen';

export const App: React.FC = () => {
  // Authentication State (App opens after login)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('safeher_user_session'));
  });

  // Navigation State
  const [currentScreen, setCurrentScreen] = useState<ScreenType>(() => {
    return localStorage.getItem('safeher_user_session') ? 'home' : 'auth';
  });

  // Pre-auth welcome splash — shown once to visitors who are not signed in.
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    return !localStorage.getItem('safeher_user_session');
  });

  // Application Data States
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [alerts, setAlerts] = useState<CommunityAlert[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);
  const [searchedDestination, setSearchedDestination] = useState<{
    name: string;
    coords: [number, number];
  }>({
    name: 'Central Street, Anna Nagar, Chennai',
    coords: [13.0850, 80.2240]
  });

  const resolveDestinationCoords = (query: string): [number, number] => {
    const q = (query || '').toLowerCase().trim();

    // Check facilities first for exact or fuzzy match
    const fac = facilities.find(f =>
      f.name.toLowerCase() === q ||
      f.name.toLowerCase().includes(q) ||
      q.includes(f.name.toLowerCase())
    );
    if (fac) return [fac.lat, fac.lng];

    const areaMap: { [key: string]: [number, number] } = {
      'anna nagar': [13.0848, 80.2140],
      't. nagar': [13.0418, 80.2341],
      't nagar': [13.0418, 80.2341],
      'adyar': [13.0012, 80.2565],
      'velachery': [12.9815, 80.2180],
      'guindy': [13.0067, 80.2206],
      'tambaram': [12.9258, 80.1179],
      'porur': [13.0382, 80.1565],
      'central': [13.0827, 80.2757],
      'central station': [13.0827, 80.2757],
      'chennai central': [13.0827, 80.2757],
      'marina': [13.0475, 80.2824],
      'marina beach': [13.0475, 80.2824],
      'mylapore': [13.0368, 80.2676],
      'koyambedu': [13.0694, 80.1948],
      'nungambakkam': [13.0569, 80.2425],
      'besant nagar': [12.9996, 80.2715],
      'thiruvanmiyur': [12.9830, 80.2594],
      'alwarpet': [13.0334, 80.2526],
      'egmore': [13.0784, 80.2608],
      'triplicane': [13.0588, 80.2757],
      'chromepet': [12.9516, 80.1462],
      'pallavaram': [12.9675, 80.1491],
      'sholinganallur': [12.9010, 80.2279],
      'omr': [12.9500, 80.2400],
      'perungudi': [12.9654, 80.2461],
      'medavakkam': [12.9171, 80.1923],
      'kilpauk': [13.0782, 80.2415],
      'ambattur': [13.1143, 80.1548],
      'avadi': [13.1186, 80.1008],
      'poonamallee': [13.0473, 80.0945],
      'tidel park': [12.9892, 80.2483],
      'airport': [12.9863, 80.1648]
    };

    for (const [key, coords] of Object.entries(areaMap)) {
      if (q.includes(key) || key.includes(q)) {
        return coords;
      }
    }

    let hash = 0;
    for (let i = 0; i < query.length; i++) hash = (hash << 5) - hash + query.charCodeAt(i);
    const lat = 12.94 + (Math.abs(hash % 1000) / 1000) * 0.16;
    const lng = 80.15 + (Math.abs((hash >> 3) % 1000) / 1000) * 0.11;
    return [Number(lat.toFixed(5)), Number(lng.toFixed(5))];
  };

  const generateRoadGridWaypoints = (start: [number, number], end: [number, number], style: 'safe' | 'shortest' | 'arterial') => {
    const pts: [number, number][] = [[start[0], start[1]]];
    const latDiff = end[0] - start[0];
    const lngDiff = end[1] - start[1];
    const blocks = 14;

    let curLat = start[0];
    let curLng = start[1];
    const latOffset = style === 'safe' ? -0.0035 : style === 'arterial' ? 0.0050 : 0.0008;
    const lngOffset = style === 'safe' ? 0.0040 : style === 'arterial' ? -0.0045 : -0.0008;

    for (let i = 1; i < blocks; i++) {
      const progress = i / blocks;
      const arc = Math.sin(progress * Math.PI);
      if (i % 2 === 1) {
        curLng = start[1] + (lngDiff + lngOffset * arc) * progress;
      } else {
        curLat = start[0] + (latDiff + latOffset * arc) * progress;
      }
      pts.push([Number(curLat.toFixed(5)), Number(curLng.toFixed(5))]);
    }
    pts.push([end[0], end[1]]);
    return pts;
  };

  const handleDestinationUpdate = (destName: string, customCoords?: [number, number]) => {
    const coords = customCoords || resolveDestinationCoords(destName);
    const newDest = { name: destName, coords };
    setSearchedDestination(newDest);

    const start = userPosition;

    // Immediate road grid routes (no straight lines)
    setRoutes((prevRoutes) => {
      return prevRoutes.map((r, idx) => {
        const style = idx === 0 ? 'safe' : idx === 1 ? 'shortest' : 'arterial';
        const pts = generateRoadGridWaypoints(start, coords, style);
        return {
          ...r,
          tagline: `Route along roads towards ${destName}`,
          coordinates: pts
        };
      });
    });

    setActiveRoute((prev) => {
      if (!prev) return null;
      const pts = generateRoadGridWaypoints(start, coords, 'safe');
      return {
        ...prev,
        tagline: `Route along roads towards ${destName}`,
        coordinates: pts
      };
    });

    // Asynchronously calculate real road network geometry
    const beUrl = `/api/routes/calculate?startLat=${start[0]}&startLng=${start[1]}&endLat=${coords[0]}&endLng=${coords[1]}&destName=${encodeURIComponent(destName)}`;
    fetch(beUrl)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.routes && data.routes.length === 3) {
          setRoutes((prevRoutes) => {
            return prevRoutes.map((r, idx) => {
              const road = data.routes[idx];
              if (road && road.waypoints && road.waypoints.length > 5) {
                return {
                  ...r,
                  distance_km: parseFloat(road.distance) || r.distance_km,
                  duration_min: parseInt(road.time) || r.duration_min,
                  coordinates: road.waypoints
                };
              }
              return r;
            });
          });

          setActiveRoute((prev) => {
            if (!prev) return null;
            const road = data.routes[0];
            return {
              ...prev,
              distance_km: parseFloat(road.distance) || prev.distance_km,
              duration_min: parseInt(road.time) || prev.duration_min,
              coordinates: road.waypoints
            };
          });

          showToast(`🛣️ Routes aligned according to roads in the map! (${data.routes[0].waypoints.length} road coordinates)`);
        }
      })
      .catch(() => {
        showToast(`📍 Route generated towards ${destName}`);
      });
  };

  // Live simulation & Real GPS states with persistent user preference
  const [userPosition, setUserPosition] = useState<[number, number]>(() => {
    try {
      const saved = localStorage.getItem('safeher_user_custom_location');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
          return [parsed.lat, parsed.lng];
        }
      }
    } catch {}
    return [13.0850, 80.2240];
  });
  const [gpsAccuracy, setGpsAccuracy] = useState<number>(15);
  const [isLiveGps, setIsLiveGps] = useState<boolean>(true);
  const [currentAddress, setCurrentAddress] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('safeher_user_custom_location');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.address) return parsed.address;
      }
    } catch {}
    return 'Anna Nagar, Chennai';
  });
  const [isSimulatingGps, setIsSimulatingGps] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState(72);
  const [isSosDistressActive, setIsSosDistressActive] = useState(false);
  const [notificationToast, setNotificationToast] = useState<string | null>(null);

  // Modal visibility states
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isAddContactModalOpen, setIsAddContactModalOpen] = useState(false);
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);

  const waypointIndexRef = useRef(0);

  // Reverse geocoding helper - resolves real neighborhood/locality name from GPS coordinates
  const reverseGeocode = async (lat: number, lng: number): Promise<string> => {
    try {
      // 1. Google Maps JS API Geocoder (if available in window.google.maps)
      if (typeof window !== 'undefined' && window.google && window.google.maps && window.google.maps.Geocoder) {
        try {
          const geocoder = new window.google.maps.Geocoder();
          const response = await geocoder.geocode({ location: { lat, lng } });
          if (response && response.results && response.results.length > 0) {
            const comp = response.results[0].address_components;
            const sublocality = comp.find((c: any) => c.types.includes('sublocality') || c.types.includes('neighborhood'))?.long_name;
            const locality = comp.find((c: any) => c.types.includes('locality'))?.long_name;
            const city = locality || comp.find((c: any) => c.types.includes('administrative_area_level_2'))?.long_name;
            const label = sublocality && city ? `${sublocality}, ${city}` : sublocality || city || response.results[0].formatted_address;
            if (label) {
              setCurrentAddress(label);
              return label;
            }
          }
        } catch (e) {}
      }

      // 2. High-speed client reverse geocoding via BigDataCloud
      const bdcRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
      if (bdcRes.ok) {
        const data = await bdcRes.json();
        if (data) {
          const sub = data.localityInfo?.administrative?.find((a: any) => a.adminLevel >= 8)?.name;
          const locality = data.locality || data.city;
          const state = data.principalSubdivision;
          const label = sub && locality ? `${sub}, ${locality}` : locality && state ? `${locality}, ${state}` : locality || state;
          if (label) {
            setCurrentAddress(label);
            return label;
          }
        }
      }
    } catch (e) {
      console.warn('[Reverse Geocode Warning]', e);
    }

    const fallback = `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`;
    setCurrentAddress(fallback);
    return fallback;
  };

  // User position change handler (called from map click, dragging, or search)
  const handleUserPositionChange = async (lat: number, lng: number, manualAddress?: string) => {
    setUserPosition([lat, lng]);
    setIsLiveGps(true);
    let resolved = manualAddress;
    if (!resolved) {
      resolved = await reverseGeocode(lat, lng);
    } else {
      setCurrentAddress(resolved);
    }
    try {
      localStorage.setItem('safeher_user_custom_location', JSON.stringify({
        lat,
        lng,
        address: resolved,
        updatedAt: new Date().toISOString()
      }));
    } catch {}
    showToast(`📍 Live Location updated: ${resolved}`);
  };

  // Direct Live Hardware/Device GPS Detection with Dual Hardware and Direct IP Triangulation Fallback
  const detectLiveGps = async (showToastMsg = true) => {
    if (showToastMsg) showToast('🛰️ Acquiring real-time live GPS from your device...');
    let positionLocked = false;

    const applyLocationFix = async (lat: number, lng: number, acc: number, source: string) => {
      positionLocked = true;
      console.log(`[SafeHer GPS Lock - ${source}] ${lat}, ${lng} (±${acc}m)`);
      setUserPosition([lat, lng]);
      setGpsAccuracy(acc);
      setIsLiveGps(true);

      const areaName = await reverseGeocode(lat, lng);
      try {
        localStorage.setItem('safeher_user_custom_location', JSON.stringify({
          lat,
          lng,
          address: areaName,
          isGps: true,
          accuracy: acc,
          updatedAt: new Date().toISOString()
        }));
      } catch {}

      if (showToastMsg) {
        showToast(`🎯 Live Location locked: ${areaName} (±${acc}m accuracy)`);
      }
    };

    const tryClientIpFallback = async () => {
      // 1. Direct browser IP Geolocation via ipwho.is (sees actual public client IP directly from browser)
      try {
        const res = await fetch('https://ipwho.is/');
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.latitude && data.longitude) {
            await applyLocationFix(data.latitude, data.longitude, 25, 'Live Client IP Triangulation');
            return true;
          }
        }
      } catch (e) {}

      // 2. Direct browser Geolocation via BigDataCloud client API
      try {
        const bdcRes = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client');
        if (bdcRes.ok) {
          const data = await bdcRes.json();
          if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
            await applyLocationFix(data.latitude, data.longitude, 30, 'BigDataCloud Network Triangulation');
            return true;
          }
        }
      } catch (e) {}

      // 3. Fallback to backend endpoint
      try {
        const res = await fetch('/api/location/current');
        if (res.ok) {
          const ipData = await res.json();
          if (ipData && ipData.lat && ipData.lng) {
            await applyLocationFix(ipData.lat, ipData.lng, ipData.accuracy || 30, 'Backend IP Triangulation');
            return true;
          }
        }
      } catch (e) {}

      return false;
    };

    // 1. Browser Hardware GPS / Sensor
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      if (typeof navigator.permissions !== 'undefined' && navigator.permissions.query) {
        navigator.permissions.query({ name: 'geolocation' }).then((status) => {
          if (status.state === 'denied') {
            console.warn('[SafeHer GPS] Geolocation permission is blocked in browser settings.');
            showToast('⚠️ Location blocked in browser. Click the icon in address bar to Allow Location, or tap anywhere on the map.');
            tryClientIpFallback();
          }
        }).catch(() => {});
      }

      // Fast network/Wi-Fi fix (timeout 6s)
      navigator.geolocation.getCurrentPosition(
        (pos) => applyLocationFix(pos.coords.latitude, pos.coords.longitude, Math.round(pos.coords.accuracy || 15), 'Fast Network Fix'),
        () => {},
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );

      // High-Accuracy Sensor Fix (timeout 12s)
      navigator.geolocation.getCurrentPosition(
        (pos) => applyLocationFix(pos.coords.latitude, pos.coords.longitude, Math.round(pos.coords.accuracy || 8), 'High-Accuracy Sensor Fix'),
        async (err) => {
          console.warn('[Browser GPS Warning]', err.message);
          if (!positionLocked) {
            const ok = await tryClientIpFallback();
            if (!ok && err.code === 1) {
              showToast('📍 Tap anywhere on map or drag the blue pin to pinpoint your location.');
            }
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    } else {
      await tryClientIpFallback();
    }
  };

  // Auto-acquire live GPS position immediately on mount and track movement
  useEffect(() => {
    // 1. Trigger live device GPS acquisition (silent on mount)
    detectLiveGps(false);

    // 2. Continuous real-time watchPosition for continuous tracking as user moves
    let watchId: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = Math.round(pos.coords.accuracy || 15);
          setUserPosition([lat, lng]);
          setGpsAccuracy(acc);
          setIsLiveGps(true);
          const areaName = await reverseGeocode(lat, lng);
          try {
            localStorage.setItem('safeher_user_custom_location', JSON.stringify({
              lat,
              lng,
              address: areaName,
              isGps: true,
              accuracy: acc,
              updatedAt: new Date().toISOString()
            }));
          } catch {}
        },
        (err) => {
          console.warn('[SafeHer GPS Watch]', err.message);
        },
        { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
      );
    }

    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, []);

  // Initial Data Fetch
  useEffect(() => {
    const initData = async () => {
      const [profData, routesData, alertsData, facilitiesData, contactsData, sessionData] =
        await Promise.all([
          api.getProfile(),
          api.getRoutes(),
          api.getAlerts(),
          api.getFacilities(),
          api.getContacts(),
          api.getLiveSession('7f3a9d24')
        ]);

      setProfile(profData);
      setRoutes(routesData);
      setActiveRoute(routesData[0]);
      setAlerts(alertsData);
      setFacilities(facilitiesData);
      setContacts(contactsData);
      setLiveSession(sessionData);
    };

    initData();
  }, []);

  // Real-time Socket.IO Listeners
  useEffect(() => {
    // New incident reported
    socket.on('new_alert', (newAlert: CommunityAlert) => {
      setAlerts((prev) => [newAlert, ...prev.filter((a) => a.id !== newAlert.id)]);
      showToast(`📢 New Alert: ${newAlert.title} in ${newAlert.location_name}`);
    });

    // Real-time location stream from active traveler
    socket.on('location_update', (data: any) => {
      if (data.current_lat && data.current_lng) {
        setUserPosition([data.current_lat, data.current_lng]);
      }
      if (data.battery_percent !== undefined) {
        setBatteryLevel(data.battery_percent);
      }
      if (data.current_address) {
        setLiveSession((prev) => prev ? { ...prev, current_address: data.current_address } : null);
      }
    });

    // Emergency SOS alert broadcast
    socket.on('sos_alert', (data: any) => {
      setIsSosDistressActive(true);
      showToast(`🚨 ${data.message || 'Distress Alert Dispatched!'}`);
    });

    socket.on('sos_cancelled', () => {
      setIsSosDistressActive(false);
      showToast('SOS alert was cancelled.');
    });

    return () => {
      socket.off('new_alert');
      socket.off('location_update');
      socket.off('sos_alert');
      socket.off('sos_cancelled');
    };
  }, []);

  const showToast = (msg: string) => {
    setNotificationToast(msg);
    setTimeout(() => {
      setNotificationToast((current) => (current === msg ? null : current));
    }, 4500);
  };

  // Live GPS Walk Simulation Loop
  useEffect(() => {
    if (!isSimulatingGps || !activeRoute) return;

    const coords = activeRoute.coordinates;
    const interval = setInterval(() => {
      waypointIndexRef.current = (waypointIndexRef.current + 1) % coords.length;
      const nextPos = coords[waypointIndexRef.current];
      setUserPosition(nextPos);

      // Decrement battery slightly during active GPS simulation
      setBatteryLevel((prev) => Math.max(15, prev - 1));

      // Broadcast via socket & server update
      socket.emit('stream_location', {
        sessionId: '7f3a9d24',
        lat: nextPos[0],
        lng: nextPos[1],
        address: `Moving near waypoint ${waypointIndexRef.current + 1} on ${activeRoute.name}`,
        battery: batteryLevel
      });

      api.updateLiveSession('7f3a9d24', {
        current_lat: nextPos[0],
        current_lng: nextPos[1],
        battery_percent: batteryLevel
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [isSimulatingGps, activeRoute, batteryLevel]);

  const handleToggleGps = () => {
    setIsSimulatingGps((prev) => !prev);
    showToast(!isSimulatingGps ? '▶ Started Live GPS Walk Simulation' : '⏹ Stopped GPS Simulation');
  };

  const handleRefreshContacts = async () => {
    const list = await api.getContacts();
    setContacts(list);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fcfdfd] text-slate-800 font-sans antialiased relative selection:bg-brand-500 selection:text-white">
      {/* Toast Notification Banner */}
      {!showIntro && notificationToast && (
        <div className="fixed top-20 right-4 z-50 bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 animate-in fade-in slide-in-from-top-3 duration-200 flex items-center gap-2 max-w-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
          <span>{notificationToast}</span>
          <button
            onClick={() => setNotificationToast(null)}
            className="ml-auto text-slate-400 hover:text-white text-base leading-none"
          >
            &times;
          </button>
        </div>
      )}

      {/* Top Navbar (hidden on the pre-auth welcome splash) */}
      {!showIntro && (
        <Navbar
          currentScreen={currentScreen}
          onNavigate={setCurrentScreen}
          profile={profile}
          isSosActive={isSosDistressActive}
          onOpenSos={() => setIsSosModalOpen(true)}
          userPosition={userPosition}
          currentAddress={currentAddress}
          onDetectGps={() => detectLiveGps(true)}
        />
      )}

      {/* Main Dynamic Screen View based on currentScreen */}
      <main className="flex-1 flex flex-col">
        {!isAuthenticated && showIntro ? (
          <IntroScreen onGetStarted={() => setShowIntro(false)} />
        ) : !isAuthenticated || currentScreen === 'auth' ? (
          <AuthScreen
            onSuccess={(u) => {
              localStorage.setItem('safeher_user_session', JSON.stringify(u));
              setIsAuthenticated(true);
              setProfile((prev) => prev ? { ...prev, full_name: u.name || u.full_name || 'Priya', email: u.email } : null);
              setCurrentScreen('home');
            }}
            showToast={showToast}
          />
        ) : (
          <>
            {currentScreen === 'landing' && (
              <LandingPage
                onNavigate={setCurrentScreen}
                onOpenSos={() => setIsSosModalOpen(true)}
              />
            )}

            {currentScreen === 'home' && (
              <HomeMap
                onNavigate={setCurrentScreen}
                userPosition={userPosition}
                currentAddress={currentAddress}
                gpsAccuracy={gpsAccuracy}
                onDetectGps={() => detectLiveGps(true)}
                onUserPositionChange={handleUserPositionChange}
                onUpdateOriginDestination={(orig, dest, newOriginCoords) => {
                  if (newOriginCoords) {
                    handleUserPositionChange(newOriginCoords[0], newOriginCoords[1], orig);
                  } else if (orig && !orig.startsWith('Current Location')) {
                    const coords = resolveDestinationCoords(orig);
                    handleUserPositionChange(coords[0], coords[1], orig);
                  }
                  if (dest) {
                    handleDestinationUpdate(dest);
                  }
                }}
              />
            )}

            {currentScreen === 'routes' && (
              <RouteOptions
                onNavigate={setCurrentScreen}
                routes={routes}
                destination={searchedDestination}
                onSelectRouteForNavigation={(route) => {
                  setActiveRoute(route);
                  setCurrentScreen('navigation');
                }}
                userPosition={userPosition}
              />
            )}

            {currentScreen === 'navigation' && (
              <LiveNavigation
                onNavigate={setCurrentScreen}
                activeRoute={activeRoute || routes[0]}
                userPosition={userPosition}
                destination={searchedDestination}
                isSimulating={isSimulatingGps}
                onToggleSimulation={handleToggleGps}
              />
            )}

            {currentScreen === 'share' && (
              <ShareLiveLocation
                onNavigate={setCurrentScreen}
                session={liveSession}
                onStopSharing={() => {
                  setLiveSession((prev) => prev ? { ...prev, is_active: false } : null);
                  showToast('Live location sharing has stopped.');
                }}
              />
            )}

            {currentScreen === 'recipient1' && (
              <LiveLocationRecipient
                session={liveSession}
                onNavigate={setCurrentScreen}
                userPosition={userPosition}
                batteryLevel={batteryLevel}
                variant={1}
              />
            )}

            {currentScreen === 'recipient2' && (
              <LiveLocationRecipient
                session={liveSession}
                onNavigate={setCurrentScreen}
                userPosition={userPosition}
                batteryLevel={batteryLevel}
                variant={2}
              />
            )}

            {currentScreen === 'alerts' && (
              <CommunityAlerts
                alerts={alerts}
                onOpenReportModal={() => setIsReportModalOpen(true)}
                onNavigate={setCurrentScreen}
              />
            )}

            {currentScreen === 'facilities' && (
              <NearbyFacilities
                facilities={facilities}
                onNavigate={setCurrentScreen}
                onSelectDestination={(dest, coords) => {
                  handleDestinationUpdate(dest, coords);
                  showToast(`🎯 Routing to ${dest} via real road corridors`);
                }}
                userPosition={userPosition}
                currentAddress={currentAddress}
                onDetectGps={() => detectLiveGps(true)}
                onUserPositionChange={(lat, lng, addr) => handleUserPositionChange(lat, lng, addr)}
              />
            )}

            {currentScreen === 'sos' && (
              <SOSCenter
                contacts={contacts}
                onOpenSosModal={() => setIsSosModalOpen(true)}
                onOpenAddContactModal={() => setIsAddContactModalOpen(true)}
                onRefreshContacts={handleRefreshContacts}
                onNavigate={setCurrentScreen}
              />
            )}

            {currentScreen === 'profile' && profile && (
              <ProfileSettings
                profile={profile}
                onNavigate={setCurrentScreen}
                onOpenEditModal={() => setIsEditProfileModalOpen(true)}
                onUpdateProfile={(updated) => setProfile(updated)}
              />
            )}

            {currentScreen === 'admin' && (
              <AdminDashboard />
            )}
          </>
        )}
      </main>

      {/* Floating Simulation & Screen Switching Bar (hidden on the pre-auth welcome splash) */}
      {!showIntro && (
        <SimulationBar
          currentScreen={currentScreen}
          onSelectScreen={setCurrentScreen}
          isSimulatingGps={isSimulatingGps}
          onToggleGpsSimulation={handleToggleGps}
          batteryLevel={batteryLevel}
          onTriggerSosModal={() => setIsSosModalOpen(true)}
        />
      )}

      {/* Modals */}
      <ReportIncidentModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        onSuccess={(newAlert) => {
          setAlerts((prev) => [newAlert, ...prev]);
          showToast(`Report submitted: ${newAlert.title}`);
        }}
      />

      <AddContactModal
        isOpen={isAddContactModalOpen}
        onClose={() => setIsAddContactModalOpen(false)}
        onSuccess={(contact) => {
          setContacts((prev) => [contact, ...prev]);
          showToast(`Added contact: ${contact.name}`);
        }}
      />

      {profile && (
        <EditProfileModal
          isOpen={isEditProfileModalOpen}
          onClose={() => setIsEditProfileModalOpen(false)}
          profile={profile}
          onSuccess={(updated) => {
            setProfile(updated);
            showToast('Profile updated successfully.');
          }}
        />
      )}

      <SOSDistressModal
        isOpen={isSosModalOpen}
        onClose={() => setIsSosModalOpen(false)}
        userLocation={userPosition}
        onAlertDispatched={() => {
          setIsSosDistressActive(true);
        }}
      />
    </div>
  );
};

export default App;
