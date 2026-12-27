import { ScreenBoundary } from './components/ScreenBoundary';
import { OfflineNotice } from './components/TravelStatus';
import './theme.css';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ScreenType,
  RouteOption,
  RouteResult,
  TravelMode,
  Facility,
  TrustedContact,
  UserProfile,
  UserRole,
  AppNotification,
  Personalization,
  SavedPlace
} from './types';
import { api, clearStoredSession, getAuthToken, SESSION_KEY, TOKEN_KEY, SessionExpiredError } from './services/api';
import { coordinates, useDeviceLocation, type Point } from './useDeviceLocation';
import { navigationRoute } from './services/routePriorities';
import type { RouteStop } from './services/placeSuggestions';
import { primeNativeGeolocation } from './services/nativeGeo';

import { Navbar } from './components/Navbar';
import { SettingsDialog } from './components/SettingsDialog';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
const AddContactModal = React.lazy(() => import('./components/AddContactModal').then(m => ({default:m.AddContactModal})));
const EditProfileModal = React.lazy(() => import('./components/EditProfileModal').then(m => ({default:m.EditProfileModal})));

import { IntroScreen } from './screens/IntroScreen';
const SOSCenter = React.lazy(() => import('./screens/SOSCenter').then(m => ({default:m.SOSCenter})));

const ContactsScreen = React.lazy(() => import('./screens/ContactsScreen').then(m => ({default:m.ContactsScreen})));

const AuthScreen = React.lazy(() => import('./screens/AuthScreen').then(m => ({default:m.AuthScreen})));

import type { Trip } from './components/SavedTrips';
const AccountDialog = React.lazy(() => import('./components/AccountDialog').then(m => ({ default: m.AccountDialog })));
const SavedTrips = React.lazy(() => import('./components/SavedTrips'));
const HomeMap = React.lazy(() => import('./screens/HomeMap').then(m => ({ default: m.HomeMap })));
const RouteOptions = React.lazy(() => import('./screens/RouteOptions').then(m => ({ default: m.RouteOptions })));
const LiveNavigation = React.lazy(() => import('./screens/LiveNavigation').then(m => ({ default: m.LiveNavigation })));
const NearbyFacilities = React.lazy(() => import('./screens/NearbyFacilities').then(m => ({ default: m.NearbyFacilities })));
const AdminDashboard = React.lazy(() => import('./screens/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const ProfileSettings = React.lazy(() => import('./screens/ProfileSettings').then(m => ({ default: m.ProfileSettings })));
const emptyTrip: RouteResult & { loading: boolean } = {
  loading: false, routes: [], routingAvailable: true, safetyAvailable: false, corridorMeters: 500, disclaimer: ''
};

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
  const [mode, setMode] = useState<TravelMode>('car');
  const pendingTrip = useRef<AbortController | null>(null);
  const [activeRoute, setActiveRoute] = useState<RouteOption | null>(null);
  const [routeStatus, setRouteStatus] = useState(emptyTrip);
  const { routes } = routeStatus;
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facilityDate, setFacilityDate] = useState<string>();
  const [locationChoice, setLocationChoice] = useState<'ask'|'auto'|'manual'>('auto');
  const [facilitiesDegraded, setFacilitiesDegraded] = useState(false);
  const [contactStatus, setContactStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [searchedDestination, setSearchedDestination] = useState<{ name: string; coords: Point }>();
  const { origin, locating, notice, locate, selectOrigin } = useDeviceLocation(isAuthenticated, locationChoice === 'auto');
  const userPosition = origin?.coords;
  const currentAddress = origin?.address || (userPosition ? coordinates(userPosition) : '');
  const [facilitiesLoading, setFacilitiesLoading] = useState(false);
  const [facilitiesAttempt, retryFacilities] = React.useReducer(n => n + 1, 0);

  const [savedView, setSavedView] = useState<'list' | 'save' | null>(null);
  const [saved, setSaved] = useState<Personalization>();
  const savedRequest = useRef(0);
  const refreshSaved = useCallback(async () => {
    const request = ++savedRequest.current;
    if (!getAuthToken()) return false;
    try {
      const result = await api.personalization.getAll();
      if (!result?.preferences || request !== savedRequest.current) return false;
      setSaved(result);
      return true;
    } catch { return false; }
  }, []);
  useEffect(() => {
    setSaved(undefined);
    if (sessionUser?.id) void refreshSaved();
    return () => { ++savedRequest.current; };
  }, [sessionUser?.id, refreshSaved]);
  const openSaved = () => setSavedView('list');
  const priority = saved?.preferences.emergencyContacts.priorityOrder || [];
  const rank = (c: TrustedContact) => {
    const index = priority.indexOf(String(c.id));
    return index < 0 ? priority.length : index;
  };
  const orderedContacts = [...contacts].sort((a,b) => rank(a)-rank(b));
  const [planned, setPlanned] = useState<Trip>();
  const journey = useRef<Partial<import('./types').JourneyEntry> | null>(null);
  const history = saved?.preferences.privacy;
  const finishJourney = () => {
    const entry = journey.current;
    journey.current = null;
    if (entry && history?.saveJourneyHistory) {
      void api.personalization.addJourney({...entry, ended_at:new Date().toISOString()})
        .then(() => refreshSaved()).catch(() => showToast('Journey could not be saved.'));
    }
  };

  // A slow geocode or mode change must never replace a newer trip.
  const beginTrip = () => {
    pendingTrip.current?.abort();
    // The previous trip may still be loading when a replacement geocode fails.
    setRouteStatus(previous => previous.loading ? emptyTrip : previous);
    pendingTrip.current = new AbortController();
    return pendingTrip.current.signal;
  };

  const clearTrip = () => {
    pendingTrip.current?.abort();
    setRouteStatus(emptyTrip);
    setActiveRoute(null);
  };

  const setManualOrigin = (...args: Parameters<typeof selectOrigin>) => {
    setLocationChoice('manual');
    selectOrigin(...args);
  };

  const chooseStart = (...args: Parameters<typeof selectOrigin>) => {
    clearTrip();
    setManualOrigin(...args);
  };

  const locateStart = () => {
    clearTrip();
    if (locationChoice !== 'auto') setLocationChoice('auto');
    else locate();
  };

  const runRouting = async (name: string, coords: Point, start: Point, travelMode: TravelMode, signal: AbortSignal) => {
    setPlanned({
      origin: {label: start === userPosition && currentAddress ? currentAddress : coordinates(start), address:'', lat:start[0],lng:start[1]},
      destination: {label:name, address:'',lat:coords[0],lng:coords[1]}, mode:travelMode
    });
    setSearchedDestination({ name, coords });
    setActiveRoute(null);
    setRouteStatus({ ...emptyTrip, loading: true });
    setCurrentScreen('routes');
    const result = await api.calculateRoutes(start, coords, name, travelMode, signal, '1');
    if (signal.aborted) return;
    setRouteStatus({ ...result, loading: false, routingAvailable: result.routingAvailable && result.routes.length > 0 });
    setActiveRoute(navigationRoute(result));
    if (result.scoringPending) {
      void api.calculateRoutes(start, coords, name, travelMode, signal).then(scored => {
        if (signal.aborted) return;
        setRouteStatus(previous => previous.scoringPending && scored.routes.length === result.routes.length &&
          scored.routes.every((r,i) => r.id === result.routes[i].id && r.distance_km === result.routes[i].distance_km)
          ? {...scored, loading:false} : {...previous,scoringPending:false});
      });
    }
  };

  const changeMode = (next: TravelMode) => {
    setMode(next);
    if (currentScreen === 'routes' && searchedDestination && userPosition) {
      void runRouting(searchedDestination.name, searchedDestination.coords, userPosition, next, beginTrip());
    } else {
      clearTrip();
    }
  };

  const handleDestinationUpdate = async (destName: string, customCoords?: Point, start = userPosition, signal = beginTrip()) => {
    if (!start) {
      showToast('Choose a starting point before finding a route.');
      return;
    }
    let coords = customCoords;
    if (!coords) {
      const matches = await api.searchPlaces(destName, start, signal);
      if (signal.aborted) return;
      if (!matches.length) {
        showToast('Couldn’t find “' + destName + '”. Try a more specific destination.');
        return;
      }
      coords = [matches[0].lat, matches[0].lng];
    }
    if (history?.saveRecentSearches) {
      void api.personalization.addSearch({query:destName,lat:coords[0],lng:coords[1]})
        .then(() => refreshSaved()).catch(() => showToast('Search could not be saved.'));
    }
    await runRouting(destName, coords, start, mode, signal);
  };

  const planSaved = (place: SavedPlace, from?: SavedPlace, savedMode?: string) => {
    setSavedView(null);
    const to: Point = [place.lat,place.lng];
    if (!from) {
      void handleDestinationUpdate(place.label || place.address, to);
      return;
    }
    if (from.lat == null || from.lng == null) return showToast('Choose a starting point on the map.');
    const next = savedMode === 'walk' || savedMode === 'two_wheeler' ? savedMode : 'car';
    setMode(next);
    setManualOrigin(from.lat, from.lng, from.label || from.address);
    void runRouting(place.label || place.address, to, [from.lat,from.lng], next, beginTrip());
  };

  const planFromHome = async (typedOrigin: string, destination?: RouteStop) => {
    const signal = beginTrip();
    let start = userPosition;
    if (typedOrigin) {
      const [match] = await api.searchPlaces(typedOrigin, userPosition, signal);
      if (signal.aborted) return false;
      if (!match) {
        showToast('Starting point not found. Try a full address or tap the map.');
        return false;
      }
      start = [match.lat, match.lng];
      setRouteStatus(emptyTrip);
      setActiveRoute(null);
      setManualOrigin(...start, match.shortName || typedOrigin);
    }
    if (destination) await handleDestinationUpdate(destination.name.trim(), destination.coords, start, signal);
    return true;
  };

  const [notificationToast, setNotificationToast] = useState<string | null>(null);

  const [accountDialog, setAccountDialog] = useState<'security' | 'details' | null>(null);
  const [isAddContactModalOpen, setIsAddContactModalOpen] = useState(false);
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [isSosModalOpen, setIsSosModalOpen] = useState(false);

  const endSession = useCallback((expired: boolean) => {
    clearStoredSession();
    setAccountDialog(null);
    setSavedView(null);
    setPlanned(undefined);
    journey.current = null;
    setLocationChoice('auto');
    setSessionUser(null);
    setSessionExpired(expired);
    setShowIntro(false);
    setCurrentScreen('auth');
    setIsEditProfileModalOpen(false);
    setIsAddContactModalOpen(false);
    setIsSosModalOpen(false);
    setContactStatus('loading');
    settingsDialog.current?.close();
    setProfile(null);
    setContacts([]);
    setActiveRoute(null);
    setSearchedDestination(undefined);
    pendingTrip.current?.abort();
    setMode('car');
    setRouteStatus(emptyTrip);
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

  // Packaged app only: ask for the native location permission once at startup so
  // the WebView's navigator.geolocation (live location, SOS) works. No-op on web.
  useEffect(() => { void primeNativeGeolocation(); }, []);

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

  const [contactAttempt, handleRefreshContacts] = React.useReducer(n => n + 1, 0);
  useEffect(() => {
    if (!sessionUser) return;
    let cancelled = false;
    setContactStatus('loading');
    api.getContacts().then(data => {
      if (cancelled) return;
      setContacts(data);
      setContactStatus('ready');
    }).catch(() => {
      if (cancelled) return;
      setContacts([]);
      setContactStatus('error');
    });
    return () => { cancelled = true; };
  }, [sessionUser, contactAttempt]);

  // Home and SOS share one lookup per area. Avoid requests for the overview
  // or GPS jitter and discard responses for a previously selected position.
  // Send the measured point (not the centre of a rounded 100 m grid).
  // Only move the query centre for meaningful movement or a new manual pin.
  const [nearby, setNearby] = useState<Point>();
  useEffect(() => {
    setNearby(previous => {
      if (!userPosition || !previous || origin?.source === 'manual') return userPosition;
      const dy = userPosition[0] - previous[0];
      const dx = (userPosition[1] - previous[1]) * Math.cos(previous[0] * Math.PI / 180);
      return Math.hypot(dx,dy) * 111320 >= 35 ? userPosition : previous;
    });
  }, [userPosition, origin?.source]);
  const nearbyLat = nearby?.[0];
  const nearbyLng = nearby?.[1];
  useEffect(() => {
    setFacilities([]);
    setFacilityDate(undefined);
    setFacilitiesDegraded(false);
    setFacilitiesLoading(false);
    if (!isAuthenticated || nearbyLat == null || nearbyLng == null) return;
    let cancelled = false;
    const controller = new AbortController();
    setFacilitiesLoading(true);
    const timer = setTimeout(async () => {
      const result = await api.getFacilities({ lat: nearbyLat, lng: nearbyLng, signal:controller.signal });
      if (cancelled) return;
      setFacilities(result.facilities);
      setFacilityDate(result.asOf);
      setFacilitiesDegraded(!result.available || result.degraded);
      setFacilitiesLoading(false);
    }, 70);
    return () => { cancelled = true; controller.abort(); clearTimeout(timer); };
  }, [isAuthenticated, nearbyLat, nearbyLng, facilitiesAttempt]);

  // Reconnect reads, never replay a write or start a sharing session.
  useEffect(() => {
    if (!isAuthenticated) return;
    const reconnect = () => {
      if (!profile && !loadingProfile) setProfileAttempt(n=>n+1);
      if (contactStatus === 'error') handleRefreshContacts();
      if (facilitiesDegraded && !facilitiesLoading) retryFacilities();
      if (!saved) void refreshSaved();
    };
    window.addEventListener('online',reconnect);
    return () => window.removeEventListener('online',reconnect);
  }, [isAuthenticated, profile, loadingProfile, contactStatus, facilitiesDegraded, facilitiesLoading, saved, refreshSaved]);

  useEffect(() => {
    if ((navigator as any).connection?.saveData || !navigator.onLine) return;
    if (isAuthenticated) void import('./components/LeafletMap').catch(()=>{});
    else if (showIntro) void import('./screens/AuthScreen').catch(()=>{});
  }, [isAuthenticated, showIntro]);

  // Warm the two next map screens only after login and the first render.
  useEffect(() => {
    if (!isAuthenticated || (navigator as any).connection?.saveData) return;
    const timer = setTimeout(() => {
      void import('./screens/NearbyFacilities').catch(() => {});
      void import('./screens/RouteOptions').catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  // Load the notification connection only for a signed-in user.
  useEffect(() => {
    if (!isAuthenticated) return;
    let closed = false;
    let disconnect: (() => void) | undefined;
    void import('./services/socket').then(({socket}) => {
      if (closed) return;
      const published = (data: { title?: string }) => {
        refreshNotifications();
        if (saved?.preferences.notifications.announcements !== false) showToast(data?.title || 'New safety announcement');
      };
      socket.on('announcement_published', published);
      socket.connect();
      disconnect = () => { socket.off('announcement_published', published); socket.disconnect(); };
    }).catch(() => { /* The notification poll is independent of Socket.IO. */ });
    return () => { closed = true; disconnect?.(); };
  }, [isAuthenticated, saved?.preferences.notifications.announcements]);

  // Pull the signed-in user's notifications (published announcements).
  const refreshNotifications = async () => {
    const token = getAuthToken();
    if (!token) return;
    try {
      const { notifications: list, unread } = await api.getNotifications();
      if (getAuthToken() !== token) return;
      setNotifications(list);
      setNotifUnread(unread);
    } catch (error) {
      if (getAuthToken() === token && error instanceof SessionExpiredError) endSession(true);
    }
  };

  // Load notifications on sign-in and poll periodically as a fallback to sockets.
  useEffect(() => {
    if (!isAuthenticated) { setNotifications([]); setNotifUnread(0); return; }
    refreshNotifications();
    const id = setInterval(() => {
      if (!document.hidden && navigator.onLine) void refreshNotifications();
    }, 60000);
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

  // Announce screen changes and keep keyboard focus out of the previous tab.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    document.title = 'SafeHer Route · ' + (showIntro ? 'Welcome' : currentScreen === 'auth' ? 'Sign in' :
      currentScreen === 'sos' ? 'SOS' : currentScreen[0].toUpperCase() + currentScreen.slice(1));
    if (!document.querySelector('dialog[open]')) main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [currentScreen, showIntro]);

  return (
    <div className="min-h-screen bg-[#fcfdfd] text-slate-800 font-sans antialiased relative selection:bg-brand-500 selection:text-white">
      <a href="#web-main" className="skip-content">Skip to content</a>
      <SettingsDialog onSaved={openSaved} dialog={settingsDialog} currentScreen={currentScreen} onNavigate={setCurrentScreen} />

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
          onOpenSos={() => setIsSosModalOpen(true)}
          currentAddress={locating ? 'Locating…' : currentAddress}
          deviceLocation={origin?.source === 'device' && !notice}
          onDetectGps={currentScreen === 'home' || currentScreen === 'facilities' ? locateStart : locate}
          notifications={notifications}
          unreadCount={notifUnread}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />
      )}

      <OfflineNotice />

      {/* Toast Notification Banner */}
      {currentScreen !== 'auth' && !showIntro && notificationToast && (
        <div role="status" className="mx-3 my-2 sm:mx-auto bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 animate-in fade-in slide-in-from-top-3 duration-200 flex items-center gap-2 max-w-xl">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
          <span>{notificationToast}</span>
          <button
            aria-label="Dismiss message"
            onClick={() => setNotificationToast(null)}
            className="ml-auto min-h-8 min-w-8 text-slate-300 hover:text-white text-base leading-none"
          >
            &times;
          </button>
        </div>
      )}

      {/* Main Dynamic Screen View based on currentScreen */}
      <main ref={main} id="web-main" tabIndex={-1} className={`flex-1 flex flex-col ${showIntro || currentScreen === 'auth' ? '' : 'pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0'}`}>
        {!isAuthenticated && showIntro ? (
          <IntroScreen onGetStarted={() => setShowIntro(false)} />
        ) : !isAuthenticated || currentScreen === 'auth' ? (
          <React.Suspense fallback={<p role="status" className="p-6">Loading sign in…</p>}>
          <AuthScreen
            sessionExpired={sessionExpired}
            onSuccess={(u) => {
              setSessionExpired(false);
              setLoadingProfile(true);
              setLocationChoice('ask');
              setSessionUser(u);
              setCurrentScreen('home');
            }}
            showToast={showToast}
          />
          </React.Suspense>
        ) : (
          <>
            {locationChoice === 'ask' && !origin && (currentScreen === 'home' || currentScreen === 'facilities') && (
              <section aria-labelledby="locate-title" className="flex flex-wrap items-center gap-3 border-b border-emerald-100 bg-brand-50 px-4 py-3 sm:px-6">
                <div className="min-w-0 flex-1 basis-52">
                  <h2 id="locate-title" className="font-bold text-brand-900">Enable location for SafeHer Route?</h2>
                  <p className="mt-1 text-sm text-slate-700">Use your position for routes and nearby help. Sharing with contacts is a separate action.</p>
                </div>
                <button type="button" className="min-h-11 rounded-xl bg-brand-700 px-4 font-semibold text-white"
                  onClick={locateStart}>Enable location</button>
                <button type="button" className="min-h-11 px-3 font-semibold text-brand-800"
                  onClick={() => setLocationChoice('manual')}>Choose manually</button>
              </section>
            )}
            {sessionUser.profile_complete === false && ['home', 'profile'].includes(currentScreen) && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-50 px-4 py-2 text-sm text-brand-800 sm:px-6">
                <span>Add your mobile number, date of birth and gender.</span>
                <button type="button" className="min-h-11 font-semibold underline" onClick={() => setAccountDialog('details')}>Complete your profile</button>
              </div>
            )}
            {/* Keep the watcher and delivery queue alive across page changes. */}
            <ScreenBoundary>
            <React.Suspense fallback={currentScreen === 'sos' || isSosModalOpen ?
              <p role="status" className="p-6">Loading SOS controls. In an emergency call local emergency services directly.</p> : null}>
            <SOSCenter
              key={sessionUser.id}
              visible={currentScreen === 'sos'}
              currentAddress={currentAddress}
              modalOpen={isSosModalOpen}
              onCloseModal={() => setIsSosModalOpen(false)}
              onNavigate={setCurrentScreen}
              contactStatus={contactStatus}
              facilitiesDegraded={facilitiesDegraded}
              contacts={orderedContacts}
              defaultReminders={saved?.preferences.notifications.checkInReminders}
              facilities={facilities}
              destination={searchedDestination && {
                name: searchedDestination.name,
                lat: searchedDestination.coords[0],
                lng: searchedDestination.coords[1]
              }}
              onOpenSosModal={() => setIsSosModalOpen(true)}
              onOpenAddContactModal={() => setIsAddContactModalOpen(true)}
              onRefreshContacts={handleRefreshContacts}
              showToast={showToast}
            />
            </React.Suspense>
            </ScreenBoundary>
            <ScreenBoundary key={currentScreen}>
            <React.Suspense fallback={<p role="status" className="p-6 text-center text-slate-700">Loading screen…</p>}>
            {currentScreen === 'home' && (
              <HomeMap onSaved={openSaved}
                mode={mode}
                onModeChange={changeMode}
                previousDestination={searchedDestination}
                displayName={profile?.full_name || sessionUser?.full_name || sessionUser?.name}
                onNavigate={setCurrentScreen}
                origin={origin}
                locationNotice={notice}
                locating={locating}
                onDetectGps={locateStart}
                onUserPositionChange={chooseStart}
                onUpdateOriginDestination={planFromHome}
                facilities={facilities}
                loadingFacilities={facilitiesLoading}
                facilitiesDegraded={facilitiesDegraded}
                facilityDate={facilityDate}
                retryFacilities={retryFacilities}
              />
            )}

            {currentScreen === 'routes' && (
              <RouteOptions onSave={() => setSavedView('save')}
                mode={mode}
                onModeChange={changeMode}
                onNavigate={setCurrentScreen}
                routeStatus={routeStatus}
                onRetry={() => searchedDestination && handleDestinationUpdate(searchedDestination.name, searchedDestination.coords)}
                destination={searchedDestination}
                onSelectRouteForNavigation={(route) => {
                  journey.current = history?.saveJourneyHistory && planned ? {
                    ...planned, distance_km:route.distance_km, started_at:new Date().toISOString()
                  } : null;
                  setActiveRoute(route);
                  setCurrentScreen('navigation');
                }}
                userPosition={userPosition}
              />
            )}

            {currentScreen === 'navigation' && (activeRoute || routes[0]) ? (
              <LiveNavigation onArrival={finishJourney}
                mode={mode}
                onNavigate={setCurrentScreen}
                activeRoute={activeRoute || routes[0]}
                origin={origin}
                onLocate={locate}
                locationNotice={notice}
                destination={searchedDestination}
                onReroute={result => {
                  setRouteStatus({ ...result, loading: false });
                  setActiveRoute(navigationRoute(result, activeRoute?.priority));
                }}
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

            {currentScreen === 'facilities' && (
              <NearbyFacilities
                mode={mode}
                facilities={facilities}
                loading={facilitiesLoading}
                facilityDate={facilityDate}
                degraded={facilitiesDegraded}
                onRetry={retryFacilities}
                onNavigate={setCurrentScreen}
                onSelectDestination={(dest, coords) => handleDestinationUpdate(dest, coords)}
                origin={origin}
                locationNotice={notice}
                locating={locating}
                onDetectGps={locateStart}
                onUserPositionChange={chooseStart}
              />
            )}

            {currentScreen === 'contacts' && (
              <ContactsScreen
                contactStatus={contactStatus}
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
              <ProfileSettings onSaved={openSaved}
                onAccountSecurity={() => setAccountDialog('security')}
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
            </React.Suspense>
            </ScreenBoundary>
          </>
        )}
      </main>

      {/* Mobile bottom tab bar (authenticated app only; hidden on lg+) */}
      {!showIntro && isAuthenticated && currentScreen !== 'auth' && (
        <BottomNav currentScreen={currentScreen} onNavigate={setCurrentScreen} />
      )}
      </div>{/* /content column */}

      <ScreenBoundary key={[savedView,accountDialog,isAddContactModalOpen,isEditProfileModalOpen].join()}>
      {sessionUser && savedView && (
        <React.Suspense fallback={<p role="status">Loading your routes…</p>}>
          <SavedTrips data={saved} trip={savedView === 'save' ? planned : undefined}
            refresh={refreshSaved} plan={planSaved} contacts={orderedContacts} onClose={() => setSavedView(null)} />
        </React.Suspense>
      )}
      {sessionUser && accountDialog && (
        <React.Suspense fallback={<p role="status">Loading account settings…</p>}>
          <AccountDialog mode={accountDialog} account={{...sessionUser, phone: profile?.phone || sessionUser.phone}}
            onClose={() => setAccountDialog(null)} onExpired={() => endSession(true)} onDeleted={() => endSession(false)}
            onComplete={user => {
              try { localStorage.setItem(SESSION_KEY, JSON.stringify(user)); }
              catch { return endSession(true); }
              setSessionUser(user);
              setAccountDialog(null);
              showToast('Profile completed.');
            }} />
        </React.Suspense>
      )}
      <React.Suspense fallback={<p role="status">Loading editor…</p>}>
      {isAddContactModalOpen && <AddContactModal
        isOpen={isAddContactModalOpen}
        onClose={() => setIsAddContactModalOpen(false)}
        onSuccess={(contact) => {
          setContacts((prev) => [contact, ...prev]);
          showToast(`Added contact: ${contact.name}`);
        }}
      />}

      {isEditProfileModalOpen && profile && (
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

      </React.Suspense>
      </ScreenBoundary>
    </div>
  );
};

export default App;
