import './theme.css';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScreenType,
  RouteOption,
  Facility,
  TrustedContact,
  UserProfile,
  LiveSession,
  UserRole,
  AppNotification
} from './types';
import { api, clearStoredSession, getAuthToken, SESSION_KEY, TOKEN_KEY, SessionExpiredError } from './services/api';
import { coordinates, useDeviceLocation, type Point } from './useDeviceLocation';
import type { RouteStop } from './services/placeSuggestions';
import { socket } from './services/socket';

import { Navbar } from './components/Navbar';
import { SettingsDialog } from './components/SettingsDialog';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { AddContactModal } from './components/AddContactModal';
import { EditProfileModal } from './components/EditProfileModal';
import { SOSDistressModal } from './components/SOSDistressModal';

import { IntroScreen } from './screens/IntroScreen';
import { HomeMap } from './screens/HomeMap';
import { RouteOptions } from './screens/RouteOptions';
import { LiveNavigation } from './screens/LiveNavigation';
import { ShareLiveLocation } from './screens/ShareLiveLocation';
import { NearbyFacilities } from './screens/NearbyFacilities';
import { SOSCenter } from './screens/SOSCenter';
import { ProfileSettings } from './screens/ProfileSettings';
import { ContactsScreen } from './screens/ContactsScreen';
import { AdminDashboard } from './screens/AdminDashboard';
import { AuthScreen } from './screens/AuthScreen';

export const App: React.FC = () => {
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const openSettings = () => settingsDialog.current?.showModal();

  const [sessionUser, setSessionUser] = useState(() => {
    try {
      const user = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      return user?.id && getAuthToken() ? user : null;
    } catch { return null; }
  });
  const isAuthenticated = Boolean(sessionUser);
  const [sessionExpired, setSessionExpired] = useState(() => {
    try { return !isAuthenticated && Boolean(localStorage.getItem(SESSION_KEY)); }
    catch { return false; }
  });
  const [showIntro, setShowIntro] = useState(!isAuthenticated && !sessionExpired);
  const [currentScreen, setCurrentScreen] = useState<ScreenType>(isAuthenticated ? 'home' : 'auth');
  const role: UserRole = sessionUser?.role || 'user';

  // Notifications (published announcements only).
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifUnread, setNotifUnread] = useState(0);

  // Application Data States
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [routeStatus, setRouteStatus] = useState<{
    loading: boolean;
    routingAvailable: boolean;
    safetyAvailable: boolean;
    disclaimer: string;
    message?: string;
  }>({ loading: false, routingAvailable: true, safetyAvailable: false, disclaimer: '' });
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facilitiesDegraded, setFacilitiesDegraded] = useState(false);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);
  const [searchedDestination, setSearchedDestination] = useState<{ name: string; coords: Point }>();
  const { origin, locating, notice, locate, selectOrigin } = useDeviceLocation(isAuthenticated);
  const userPosition = origin?.coords;
  const currentAddress = origin?.address || (userPosition ? coordinates(userPosition) : '');
  const [simulatedPosition, setSimulatedPosition] = useState<Point>();
  const [facilitiesLoading, setFacilitiesLoading] = useState(false);
  const [facilitiesAttempt, retryFacilities] = React.useReducer(n => n + 1, 0);

  // Run live routing from the user's position to real coordinates. All geometry
  // and metrics come from the backend (OSRM + OpenStreetMap) — nothing is
  // fabricated. When routing is unavailable we say so honestly instead of
  // drawing a made-up line.
  const runRouting = async (destName: string, coords: Point, start: Point) => {
    setSearchedDestination({ name: destName, coords });
    setRouteStatus({ loading: true, routingAvailable: true, safetyAvailable: false, disclaimer: '' });

    const result = await api.calculateRoutes(start, coords, destName);

    if (!result.routingAvailable || result.routes.length === 0) {
      setRoutes([]);
      setActiveRoute(null);
      setRouteStatus({
        loading: false,
        routingAvailable: false,
        safetyAvailable: false,
        disclaimer: result.disclaimer || '',
        message: result.message
      });
      showToast('⚠️ Live routing is unavailable right now. Please try again shortly.');
      return;
    }

    setRoutes(result.routes);
    setActiveRoute(result.routes[0]);
    setRouteStatus({
      loading: false,
      routingAvailable: true,
      safetyAvailable: result.safetyAvailable,
      disclaimer: result.disclaimer
    });

    const rec = result.routes.find((r) => r.is_recommended) || result.routes[0];
    showToast(
      result.safetyAvailable
        ? `🛣️ ${result.routes.length} route${result.routes.length === 1 ? '' : 's'} found • recommended: ${rec.name}`
        : `🛣️ ${result.routes.length} route${result.routes.length === 1 ? '' : 's'} found (safety scores unavailable right now)`
    );
  };

  const handleDestinationUpdate = async (destName: string, customCoords?: Point, start = userPosition) => {
    if (!start) {
      showToast('Choose a starting point before finding a route.');
      return;
    }
    let coords = customCoords;
    if (!coords) {
      const matches = await api.searchPlaces(destName, start);
      if (!matches.length) {
        showToast(`Couldn’t find “${destName}”. Try a more specific destination.`);
        return;
      }
      coords = [matches[0].lat, matches[0].lng];
    }
    setCurrentScreen('routes');
    await runRouting(destName, coords, start);
  };

  // Resolve typed starts before routing. A state update alone would leave
  // this search using the previous location until React renders again.
  const planFromHome = async (typedOrigin: string, destination?: RouteStop) => {
    let start = userPosition;
    if (typedOrigin) {
      const [match] = await api.searchPlaces(typedOrigin, userPosition);
      if (!match) {
        showToast('Starting point not found. Try a full address or tap the map.');
        return false;
      }
      start = [match.lat, match.lng];
      selectOrigin(...start, match.shortName || typedOrigin);
    }
    if (destination) await handleDestinationUpdate(destination.name.trim(), destination.coords, start);
    return true;
  };

  const [isSimulatingGps, setIsSimulatingGps] = useState(false);
  const [batteryLevel, setBatteryLevel] = useState(72);
  const [isSosDistressActive, setIsSosDistressActive] = useState(false);
  const [notificationToast, setNotificationToast] = useState<string | null>(null);

  // Modal visibility states
  const [isAddContactModalOpen, setIsAddContactModalOpen] = useState(false);
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);
  // Set when the SOS modal hands off its "share live location" action, so the
  // SOS screen fires the one-tap emergency WhatsApp alert on arrival.
  const [sosAutoShare, setSosAutoShare] = useState(false);

  const waypointIndexRef = useRef(0);

  const endSession = useCallback((expired: boolean) => {
    clearStoredSession();
    setSessionUser(null);
    setSessionExpired(expired);
    setShowIntro(false);
    setCurrentScreen('auth');
    setIsEditProfileModalOpen(false);
    setIsAddContactModalOpen(false);
    setIsSosModalOpen(false);
    settingsDialog.current?.close();
    setProfile(null);
    setContacts([]);
    setLiveSession(null);
    setActiveRoute(null);
    setSearchedDestination(undefined);
    setSimulatedPosition(undefined);
    setIsSimulatingGps(false);
    setRoutes([]);
    setNotificationToast(null);
  }, []);

  // Clear incomplete sessions left by older versions. If another tab changes
  // accounts, reload from the new session before making more owner-specific calls.
  useEffect(() => {
    if (!sessionUser) clearStoredSession();
    const syncSession = (event: StorageEvent) => {
      if (event.key === TOKEN_KEY || event.key === SESSION_KEY || event.key === null) window.location.reload();
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, [sessionUser]);

  useEffect(() => {
    if (!sessionUser) return;
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    setLoadingProfile(true);
    api.getProfile(controller.signal).then((loaded) => {
      if (cancelled) return;
      if (loaded.id !== sessionUser.id) return endSession(true);
      setProfile(loaded);
    }).catch((error) => {
      if (!cancelled && error instanceof SessionExpiredError) endSession(true);
    }).finally(() => {
      clearTimeout(timeout);
      if (!cancelled) setLoadingProfile(false);
    });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [sessionUser, profileAttempt, endSession]);

  // Neither request should delay the profile or repeat on a profile retry.
  useEffect(() => {
    if (!sessionUser) return;
    let cancelled = false;
    api.getContacts().then((data) => { if (!cancelled) setContacts(data); });
    api.getLiveSession('7f3a9d24').then((data) => { if (!cancelled) setLiveSession(data); });
    return () => { cancelled = true; };
  }, [sessionUser]);

  // Home and SOS share one lookup per area. Avoid requests for the overview
  // or GPS jitter and discard responses for a previously selected position.
  const nearbyLat = userPosition?.[0].toFixed(3);
  const nearbyLng = userPosition?.[1].toFixed(3);
  useEffect(() => {
    setFacilities([]);
    setFacilitiesDegraded(false);
    setFacilitiesLoading(false);
    if (!isAuthenticated || !nearbyLat || !nearbyLng) return;
    let cancelled = false;
    setFacilitiesLoading(true);
    const timer = setTimeout(async () => {
      const result = await api.getFacilities({ lat: Number(nearbyLat), lng: Number(nearbyLng) });
      if (cancelled) return;
      setFacilities(result.facilities);
      setFacilitiesDegraded(!result.available || result.degraded);
      setFacilitiesLoading(false);
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [isAuthenticated, nearbyLat, nearbyLng, facilitiesAttempt]);

  // Real-time Socket.IO Listeners
  useEffect(() => {
    // Real-time location stream from active traveler
    socket.on('location_update', (data: any) => {
      // A shared traveller's position is independent of this device's origin.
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
      showToast(`🚨 ${data.message || 'Emergency SOS activated.'}`);
    });

    socket.on('sos_cancelled', () => {
      setIsSosDistressActive(false);
      showToast('SOS alert was cancelled.');
    });

    // A published announcement — the ONLY admin action that reaches users —
    // refreshes the notification bell and shows a toast.
    socket.on('announcement_published', (data: any) => {
      refreshNotifications();
      showToast(`📢 ${data?.title || 'New safety announcement'}`);
    });

    return () => {
      socket.off('location_update');
      socket.off('sos_alert');
      socket.off('sos_cancelled');
      socket.off('announcement_published');
    };
  }, []);

  // Pull the signed-in user's notifications (published announcements).
  const refreshNotifications = async () => {
    if (!getAuthToken()) return;
    const { notifications: list, unread } = await api.getNotifications();
    setNotifications(list);
    setNotifUnread(unread);
  };

  // Load notifications on sign-in and poll periodically as a fallback to sockets.
  useEffect(() => {
    if (!isAuthenticated) { setNotifications([]); setNotifUnread(0); return; }
    refreshNotifications();
    const id = setInterval(refreshNotifications, 60000);
    return () => clearInterval(id);
  }, [isAuthenticated]);

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setNotifUnread((prev) => Math.max(0, prev - 1));
    await api.markNotificationRead(id);
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setNotifUnread(0);
    await api.markAllNotificationsRead();
  };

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
      setSimulatedPosition(nextPos);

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
    <div className="min-h-screen bg-[#fcfdfd] text-slate-800 font-sans antialiased relative selection:bg-brand-500 selection:text-white">
      {/* Toast Notification Banner */}
      {currentScreen !== 'auth' && !showIntro && notificationToast && (
        <div className="fixed top-16 lg:top-24 left-3 sm:left-auto right-3 z-50 bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 animate-in fade-in slide-in-from-top-3 duration-200 flex items-center gap-2 max-w-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
          <span>{notificationToast}</span>
          <button
            aria-label="Dismiss message"
            onClick={() => setNotificationToast(null)}
            className="ml-auto text-slate-400 hover:text-white text-base leading-none"
          >
            &times;
          </button>
        </div>
      )}

      <SettingsDialog dialog={settingsDialog} currentScreen={currentScreen} onNavigate={setCurrentScreen} />

      {/* Desktop left sidebar (lg+), authenticated app only */}
      {!showIntro && isAuthenticated && currentScreen !== 'auth' && (
        <Sidebar onOpenSettings={openSettings} currentScreen={currentScreen} onNavigate={setCurrentScreen} role={role} />
      )}

      {/* Content column — offset for the fixed sidebar on desktop */}
      <div className={`flex flex-col min-h-screen ${!showIntro && isAuthenticated && currentScreen !== 'auth' ? 'lg:pl-64' : ''}`}>

      {/* Top bar (authenticated app only) */}
      {!showIntro && isAuthenticated && currentScreen !== 'auth' && (
        <Navbar
          currentScreen={currentScreen}
          onNavigate={setCurrentScreen}
          profile={profile}
          role={role}
          isSosActive={isSosDistressActive}
          onOpenSos={() => setIsSosModalOpen(true)}
          currentAddress={locating ? 'Locating…' : currentAddress}
          deviceLocation={origin?.source === 'device' && !notice}
          onDetectGps={locate}
          notifications={notifications}
          unreadCount={notifUnread}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />
      )}

      {/* Main Dynamic Screen View based on currentScreen */}
      <main className={`flex-1 flex flex-col ${showIntro || currentScreen === 'auth' ? '' : 'pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0'}`}>
        {!isAuthenticated && showIntro ? (
          <IntroScreen onGetStarted={() => setShowIntro(false)} />
        ) : !isAuthenticated || currentScreen === 'auth' ? (
          <AuthScreen
            sessionExpired={sessionExpired}
            onSuccess={(u) => {
              setSessionExpired(false);
              setLoadingProfile(true);
              setSessionUser(u);
              setCurrentScreen('home');
            }}
            showToast={showToast}
          />
        ) : (
          <>
            {currentScreen === 'home' && (
              <HomeMap
                displayName={profile?.full_name || sessionUser?.full_name || sessionUser?.name}
                onNavigate={setCurrentScreen}
                origin={origin}
                locationNotice={notice}
                locating={locating}
                onDetectGps={locate}
                onUserPositionChange={selectOrigin}
                onUpdateOriginDestination={planFromHome}
                facilities={facilities}
                loadingFacilities={facilitiesLoading}
                facilitiesDegraded={facilitiesDegraded}
                retryFacilities={retryFacilities}
              />
            )}

            {currentScreen === 'routes' && (
              <RouteOptions
                onNavigate={setCurrentScreen}
                routes={routes}
                routeStatus={routeStatus}
                onRetry={() => searchedDestination && handleDestinationUpdate(searchedDestination.name, searchedDestination.coords)}
                destination={searchedDestination}
                onSelectRouteForNavigation={(route) => {
                  setActiveRoute(route);
                  setCurrentScreen('navigation');
                }}
                userPosition={userPosition}
              />
            )}

            {currentScreen === 'navigation' && (activeRoute || routes[0]) ? (
              <LiveNavigation
                onNavigate={setCurrentScreen}
                activeRoute={activeRoute || routes[0]}
                userPosition={(isSimulatingGps && simulatedPosition) || userPosition || (activeRoute || routes[0]).coordinates[0]}
                destination={searchedDestination}
                isSimulating={isSimulatingGps}
                onToggleSimulation={handleToggleGps}
              />
            ) : currentScreen === 'navigation' ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-10">
                <div className="text-4xl mb-3">🧭</div>
                <h2 className="text-lg font-bold text-slate-900">No active route</h2>
                <p className="text-sm text-slate-500 mt-2 max-w-sm">Choose a destination on the map and pick a route to start navigation.</p>
                <button
                  type="button"
                  onClick={() => setCurrentScreen('home')}
                  className="mt-6 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition"
                >
                  Go to map
                </button>
              </div>
            ) : null}

            {currentScreen === 'share' && (origin?.source !== 'device' || notice || locating ? (
              <div className="mx-auto max-w-sm space-y-4 p-6 text-center">
                <p>{notice || 'Confirm your device location before sharing it.'}</p>
                <button type="button" className="primary-action" disabled={locating} onClick={locate}>
                  {locating ? 'Locating…' : 'Locate me'}
                </button>
              </div>
            ) : (
              <ShareLiveLocation
                onNavigate={setCurrentScreen}
                session={liveSession}
                contacts={contacts}
                userPosition={userPosition}
                currentAddress={currentAddress}
                onStopSharing={() => {
                  setLiveSession((prev) => prev ? { ...prev, is_active: false } : null);
                  showToast('Live location sharing has stopped.');
                }}
              />
            ))}

            {currentScreen === 'facilities' && (
              <NearbyFacilities
                facilities={facilities}
                loading={facilitiesLoading}
                degraded={facilitiesDegraded}
                onRetry={retryFacilities}
                onNavigate={setCurrentScreen}
                onSelectDestination={(dest, coords) => {
                  handleDestinationUpdate(dest, coords);
                  showToast(`🎯 Routing to ${dest} via real road corridors`);
                }}
                origin={origin}
                locationNotice={notice}
                locating={locating}
                onDetectGps={locate}
                onUserPositionChange={selectOrigin}
              />
            )}

            {currentScreen === 'sos' && (
              <SOSCenter
                facilitiesDegraded={facilitiesDegraded}
                contacts={contacts}
                facilities={facilities}
                userPosition={userPosition}
                currentAddress={currentAddress}
                destination={searchedDestination && {
                  name: searchedDestination.name,
                  lat: searchedDestination.coords[0],
                  lng: searchedDestination.coords[1]
                }}
                onOpenSosModal={() => setIsSosModalOpen(true)}
                onOpenAddContactModal={() => setIsAddContactModalOpen(true)}
                onRefreshContacts={handleRefreshContacts}
                showToast={showToast}
                autoShareEmergency={sosAutoShare}
                onAutoShareHandled={() => setSosAutoShare(false)}
              />
            )}

            {currentScreen === 'contacts' && (
              <ContactsScreen
                contacts={contacts}
                onOpenAddContactModal={() => setIsAddContactModalOpen(true)}
                onRefreshContacts={handleRefreshContacts}
                showToast={showToast}
              />
            )}

            {currentScreen === 'profile' && !profile && (
              <div role="status" className="p-8 text-center text-slate-600">
                {loadingProfile ? (
                  <p>Loading your profile…</p>
                ) : (
                  <div className="mx-auto max-w-sm space-y-4">
                    <p>We couldn’t load your profile. Please try again.</p>
                    <button
                      type="button"
                      onClick={() => setProfileAttempt((attempt) => attempt + 1)}
                      className="inline-flex items-center justify-center rounded-xl bg-brand-700 px-5 py-2.5 font-semibold text-white shadow-sm hover:bg-brand-800"
                    >
                      Try again
                    </button>
                    <button
                      type="button"
                      onClick={() => endSession(false)}
                      className="ml-2 rounded-xl px-5 py-2.5 font-semibold text-brand-800 hover:bg-brand-50"
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
            )}

            {currentScreen === 'profile' && profile && (
              <ProfileSettings
                onLogout={() => endSession(false)}
                onSessionExpired={() => endSession(true)}
                onOpenSettings={openSettings}
                profile={profile}
                onNavigate={setCurrentScreen}
                onOpenEditModal={() => setIsEditProfileModalOpen(true)}
                onUpdateProfile={(updated) => setProfile(updated)}
              />
            )}

            {currentScreen === 'admin' && (
              (role === 'admin' || role === 'super_admin') ? (
                <AdminDashboard role={role} />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-10">
                  <div className="text-4xl mb-3">🔒</div>
                  <h2 className="text-lg font-bold text-slate-900">Admins only</h2>
                  <p className="text-sm text-slate-500 mt-2 max-w-sm">
                    This area is restricted to administrators. Your account doesn't have access.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCurrentScreen('home')}
                    className="mt-6 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition"
                  >
                    Back to app
                  </button>
                </div>
              )
            )}
          </>
        )}
      </main>

      {/* Mobile bottom tab bar (authenticated app only; hidden on lg+) */}
      {!showIntro && isAuthenticated && currentScreen !== 'auth' && (
        <BottomNav currentScreen={currentScreen} onNavigate={setCurrentScreen} />
      )}
      </div>{/* /content column */}

      {/* Modals */}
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
          onSessionExpired={() => endSession(true)}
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
        onActivated={() => {
          setIsSosDistressActive(true);
        }}
        onShareLocation={() => {
          setIsSosModalOpen(false);
          setSosAutoShare(true);
          setCurrentScreen('sos');
        }}
      />
    </div>
  );
};

export default App;
