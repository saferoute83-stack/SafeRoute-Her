import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ScreenType, Facility } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { api } from '../services/api';
import { ArrowRight, ArrowUpDown, ChevronRight, Hospital, Info, LoaderCircle, LocateFixed, MapPin, Pill, ShieldCheck, TrainFront } from 'lucide-react';
import journey from '../art/journey.webp';

interface HomeMapProps {
  displayName?: string;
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
  displayName,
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

  const nearby = [
    { label: 'Police', count: policeCount, icon: ShieldCheck, color: 'text-blue-700' },
    { label: 'Medical', count: hospitalCount, icon: Hospital, color: 'text-red-600' },
    { label: 'Pharmacies', count: facilities.filter(f => f.category === 'Pharmacies').length, icon: Pill, color: 'text-brand-700' },
    { label: 'Transit', count: facilities.filter(f => markerTypeFor(f.category) === 'metro').length, icon: TrainFront, color: 'text-amber-700' }
  ];

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-4 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(320px,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-4">
        <div>
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-950 lg:text-2xl">
            <span className="text-brand-700 font-medium">Hi</span> {displayName?.trim().split(/\s+/)[0] || 'there'} 👋
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">Where are you going today?</p>
        </div>
        <div className="relative isolate overflow-hidden rounded-2xl bg-brand-900 p-4 text-white sm:p-6">
          <img src={journey} alt="" className="absolute inset-y-0 right-0 -z-20 h-full w-[76%] -scale-x-100 object-cover object-left" />
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#044b25_24%,rgba(0,95,37,.94)_49%,rgba(3,124,52,.12)_82%)]" />
          <p className="text-[clamp(1rem,5.1vw,1.3rem)] font-bold tracking-tight leading-[1.2] sm:text-2xl lg:text-xl xl:text-2xl">
            Your Safety.<br />Our Technology.<br />Your Confidence.
          </p>
          <p className="mt-3 max-w-[56%] text-xs leading-relaxed sm:text-sm">Compare routes and find help along the way.</p>
        </div>

        <section data-purpose="route-search-card" aria-label="Plan a route" className="space-y-3">
          <div className="flex items-center rounded-2xl border border-slate-200 bg-white pl-4 pr-1">
            <div className="min-w-0 flex-1 divide-y divide-slate-200">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = origin.replace(/^Current Location \(/, '').replace(/\)$/, '').trim();
                  if (clean && !clean.startsWith('Current Location')) {
                    onUpdateOriginDestination(clean, destination);
                  }
                }}
                className="flex items-center gap-3"
              >
                <span className="h-3 w-3 shrink-0 rounded-full bg-brand-700 ring-4 ring-brand-50" />
                <input
                  aria-label="Origin point"
                  title={origin}
                  className="min-w-0 flex-1 text-ellipsis bg-transparent py-3 text-sm text-slate-900 focus-visible:outline-brand-700"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Starting point"
                />
                <button type="button" onClick={onDetectGps} aria-label="Locate me" title="Use my GPS location"
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-brand-50">
                  <LocateFixed size={20} />
                </button>
              </form>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-full bg-red-500 ring-4 ring-red-50" />
                <input
                  aria-label="Destination address or place"
                  className="min-w-0 flex-1 bg-transparent py-3 text-sm placeholder:text-slate-500 focus-visible:outline-brand-700"
                  placeholder="Enter a destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && destination.trim() && !e.nativeEvent.isComposing) handleFindRoutes();
                  }}
                />
              </div>
            </div>
            <button type="button" aria-label="Swap locations" onClick={handleSwap}
              className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100">
              <ArrowUpDown size={19} />
            </button>
          </div>
          <button type="button" onClick={handleFindRoutes} disabled={!destination.trim()} className="primary-action">
            Find Routes <ArrowRight size={19} aria-hidden="true" />
          </button>
        </section>

        <section aria-label="Nearby support" className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-950">Nearby support</h2>
            <button type="button" onClick={() => onNavigate('facilities')}
              className="flex items-center gap-1 py-2 text-sm font-semibold text-brand-700 hover:underline">
              View all <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          {facStatus === 'ok' ? (
            <ul className="grid grid-cols-4 gap-1.5">
              {nearby.map(({ label, count, icon: Icon, color }) => (
                <li key={label} className="flex flex-col items-center rounded-xl border border-slate-200 bg-white py-3 text-center">
                  <Icon size={21} className={color} aria-hidden="true" />
                  <span className="mt-1 text-[11px] font-medium text-slate-600">{label}</span>
                  <strong className="text-sm text-slate-950">{count}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <div role="status" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600">
              {facStatus === 'degraded'
                ? <><Info className="shrink-0 text-amber-700" size={18} /> Nearby facility data may be incomplete right now.</>
                : <><LoaderCircle size={18} className="animate-spin text-brand-700" /> Finding nearby support…</>}
            </div>
          )}
          <p className="text-xs text-slate-500">OpenStreetMap coverage varies by area.</p>
        </section>
      </div>

      <section aria-label="Map" className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 p-3">
          <MapPin size={20} className="shrink-0 text-brand-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-bold text-slate-900">{currentAddress || 'Map location'}</h2>
            <p className="text-xs text-slate-500">{userPosition[0].toFixed(5)}, {userPosition[1].toFixed(5)}</p>
          </div>
          <button type="button" onClick={onDetectGps} className="shrink-0 rounded-lg bg-brand-50 px-3 py-2.5 text-xs font-bold text-brand-800 hover:bg-brand-100">
            Locate me
          </button>
        </div>
        <div className="relative z-0 min-h-[340px] flex-1 lg:min-h-[calc(100svh-14rem)]">
          <div className="absolute inset-0">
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
        </div>
        <p className="p-3 text-center text-xs text-slate-600">Tap the map or drag the pin to set your starting point.</p>
      </section>
    </div>
  );
};
