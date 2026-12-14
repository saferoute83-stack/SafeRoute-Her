import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScreenType, Facility } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { api } from '../services/api';

interface HomeMapProps {
  onNavigate: (screen: ScreenType) => void;
  userPosition: [number, number];
  onUpdateOriginDestination: (origin: string, dest: string, newOriginCoords?: [number, number]) => void;
  currentAddress?: string;
  gpsAccuracy?: number;
  onDetectGps?: () => void;
  onUserPositionChange?: (lat: number, lng: number, address?: string) => void;
}

// Map a real OSM facility category to a marker glyph. Unknown categories fall
// back to the default marker — we never relabel a facility as something it isn't.
function markerTypeFor(category: string): MapMarkerItem['type'] {
  if (category === 'Police') return 'police';
  if (category === 'Hospitals' || category === 'Clinics') return 'hospital';
  if (category === 'Pharmacies') return 'pharmacy';
  if (category === 'Metro' || category === 'Railway' || category === 'Bus Stops') return 'metro';
  return undefined;
}

export const HomeMap: React.FC<HomeMapProps> = ({
  onNavigate,
  userPosition,
  onUpdateOriginDestination,
  currentAddress,
  onDetectGps,
  onUserPositionChange
}) => {
  const [origin, setOrigin] = useState('Current Location (Live GPS)');
  const [destination, setDestination] = useState('');

  // Real nearby support facilities (OpenStreetMap), honest about availability.
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facStatus, setFacStatus] = useState<'idle' | 'loading' | 'ok' | 'degraded'>('idle');
  const lastFetchRef = useRef<[number, number] | null>(null);

  // Keep the origin field in sync with the live reverse-geocoded address.
  useEffect(() => {
    setOrigin(currentAddress ? `Current Location (${currentAddress})` : 'Current Location (Live GPS)');
  }, [currentAddress]);

  // Load REAL nearby facilities from the backend (Overpass/OSM). Only refetch
  // when the user has moved a meaningful distance, to avoid hammering the API.
  const loadFacilities = useCallback(async (lat: number, lng: number) => {
    setFacStatus('loading');
    const res = await api.getFacilities({ lat, lng, radius: 2500 });
    lastFetchRef.current = [lat, lng];
    if (res.available && res.facilities.length > 0) {
      setFacilities(res.facilities);
      setFacStatus(res.degraded ? 'degraded' : 'ok');
    } else {
      setFacilities([]);
      setFacStatus('degraded');
    }
  }, []);

  useEffect(() => {
    const [lat, lng] = userPosition;
    const last = lastFetchRef.current;
    const movedFar =
      !last || Math.abs(last[0] - lat) > 0.008 || Math.abs(last[1] - lng) > 0.008; // ~800m+
    if (movedFar) loadFacilities(lat, lng);
  }, [userPosition, loadFacilities]);

  // Build markers ONLY from real facilities — no invented safe zones or hazards.
  const mapMarkers: MapMarkerItem[] = facilities.slice(0, 80).map((f, i) => ({
    id: f.id || `fac-${i}`,
    lat: f.lat,
    lng: f.lng,
    type: markerTypeFor(f.category),
    title: f.name || f.category,
    subtitle: f.category,
    ...(f.phone ? { phone: f.phone } : {})
  }));

  const policeCount = facilities.filter((f) => f.category === 'Police').length;
  const hospitalCount = facilities.filter((f) => f.category === 'Hospitals' || f.category === 'Clinics').length;

  const handleSwap = () => {
    const temp = origin;
    setOrigin(destination);
    setDestination(temp);
  };

  const handleFindRoutes = () => {
    onUpdateOriginDestination(origin, destination);
    onNavigate('routes');
  };

  return (
    <div className="flex-1 relative flex flex-col max-w-7xl w-full mx-auto p-3 sm:p-6 pb-20">
      <div className="relative w-full h-[72vh] min-h-[500px] lg:h-[calc(100vh-7rem)] rounded-2xl overflow-hidden border border-slate-200/90 shadow-lg bg-slate-200 flex flex-col justify-between">
        {/* Live OSM map */}
        <div className="absolute inset-0 z-0">
          <LeafletMap
            center={userPosition}
            zoom={16}
            userPosition={userPosition}
            markers={mapMarkers}
            showUserPulse={true}
            draggableUser={true}
            onUserPositionChange={(lat, lng) => onUserPositionChange?.(lat, lng)}
            onMapClick={(lat, lng) => onUserPositionChange?.(lat, lng)}
            className="w-full h-full"
          />
        </div>

        {/* Live location pill */}
        <div className="absolute top-4 left-4 z-20 pointer-events-auto max-w-[80%] sm:max-w-md">
          <div className="bg-white/95 backdrop-blur-md px-3.5 py-2 rounded-xl border border-slate-200/90 shadow-md flex items-center gap-2.5 text-xs text-slate-800">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-600"></span>
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-slate-900 truncate leading-tight">
                {currentAddress || 'Live GPS Active'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono truncate">
                {userPosition[0].toFixed(5)}° N, {userPosition[1].toFixed(5)}° E • Tap map to pinpoint
              </span>
            </div>
          </div>
        </div>

        {/* Recenter / Live GPS */}
        <div className="absolute top-4 right-4 z-20">
          <button
            type="button"
            onClick={onDetectGps}
            className="px-3.5 py-2 bg-white/95 hover:bg-white text-emerald-950 font-bold rounded-xl shadow-lg border border-slate-200/90 text-xs flex items-center gap-2 backdrop-blur-md transition hover:scale-105 cursor-pointer"
            title="Recenter to Live GPS Location"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-ping"></span>
            <span>Live GPS</span>
          </button>
        </div>

        {/* Nearby support summary (REAL counts; honest when data is incomplete) */}
        <div className="absolute top-16 left-4 z-20 max-w-[80%] sm:max-w-md">
          {facStatus === 'loading' && (
            <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-200/90 shadow-sm text-[11px] text-slate-500">
              Finding nearby support facilities…
            </div>
          )}
          {facStatus === 'ok' && (
            <div className="bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-200/90 shadow-sm text-[11px] text-slate-700 flex items-center gap-3">
              <span className="font-semibold">🛡️ {policeCount} police</span>
              <span className="font-semibold">🏥 {hospitalCount} medical</span>
              <span className="text-slate-400">nearby (OSM)</span>
            </div>
          )}
          {facStatus === 'degraded' && (
            <div className="bg-amber-50/95 backdrop-blur-md px-3 py-1.5 rounded-lg border border-amber-200 shadow-sm text-[11px] text-amber-800">
              Nearby facility data may be incomplete right now.
            </div>
          )}
        </div>

        {/* Route search panel */}
        <section className="relative z-20 m-4 sm:m-6 mt-auto" data-purpose="route-search-card">
          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-2xl border border-slate-200/90 max-w-4xl mx-auto">
            <div className="flex flex-col gap-3">
              <div className="relative bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col justify-between">
                {/* Origin */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = origin.replace(/^Current Location \(/, '').replace(/\)$/, '').trim();
                    if (clean && !clean.startsWith('Current Location')) {
                      onUpdateOriginDestination(clean, destination);
                    }
                  }}
                  className="relative flex items-center space-x-3 py-1.5 border-b border-slate-200/70"
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 ring-4 ring-emerald-100 shrink-0" title="Your Live GPS Position"></span>
                  <input
                    aria-label="Origin point"
                    className="w-full bg-transparent border-0 p-0 text-slate-800 text-sm sm:text-base font-semibold focus:ring-0 placeholder:text-slate-400"
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Search origin address or area…"
                  />
                  <button
                    type="button"
                    onClick={onDetectGps}
                    className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 shrink-0 flex items-center gap-1 cursor-pointer transition"
                    title="Refresh Live GPS location"
                  >
                    <span>🎯</span>
                    <span>Locate Me</span>
                  </button>
                </form>

                {/* Destination */}
                <div className="flex items-center space-x-3 py-1.5 pt-2.5">
                  <span className="text-rose-500 shrink-0">
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"></path>
                    </svg>
                  </span>
                  <input
                    aria-label="Destination address or place"
                    className="w-full bg-transparent border-0 p-0 text-slate-800 text-sm sm:text-base focus:ring-0 placeholder:text-slate-400"
                    placeholder="Where to? Enter a destination…"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                  />
                </div>

                {/* Swap */}
                <button
                  type="button"
                  aria-label="Swap locations"
                  onClick={handleSwap}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition"
                  title="Swap origin and destination"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M7 16V4m0 0L3 8m4-4l4 4m6 4v12m0 0l4-4m-4 4l-4-4" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </button>
              </div>

              {/* Find routes */}
              <button
                type="button"
                onClick={handleFindRoutes}
                disabled={!destination.trim()}
                className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-center shadow-md shadow-emerald-900/10 hover:shadow-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-700 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Find Routes from Live Location</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M14 5l7 7m0 0l-7 7m7-7H3" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </button>

              <p className="text-[10px] text-slate-400 text-center leading-relaxed">
                Map markers show real police, hospitals, pharmacies and transit from OpenStreetMap near you. Coverage can vary by area.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
