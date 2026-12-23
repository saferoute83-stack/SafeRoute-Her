import { GpsStatus, FacilitySkeleton } from '../components/TravelStatus';
import React, { useState } from 'react';
import { ScreenType, Facility, TravelMode } from '../types';
import { TravelModes } from '../components/TravelModes';
import { PlaceInput } from '../components/PlaceInput';
import type { RouteStop } from '../services/placeSuggestions';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { coordinates, OVERVIEW_CENTER, type Origin } from '../useDeviceLocation';
import { ArrowRight, ArrowUpDown, ChevronRight, Hospital, Info, LoaderCircle, LocateFixed, MapPin, Pill, ShieldCheck, TrainFront } from 'lucide-react';
import journey from '../art/journey.webp';

interface HomeMapProps {
  onSaved: () => void;
  mode: TravelMode;
  onModeChange: (mode: TravelMode) => void;
  displayName?: string;
  previousDestination?: RouteStop;
  onNavigate: (screen: ScreenType) => void;
  origin: Origin | null;
  locating: boolean;
  locationNotice: string;
  onUpdateOriginDestination: (origin: string, dest?: RouteStop) => Promise<boolean>;
  onDetectGps: () => void;
  facilities: Facility[];
  loadingFacilities: boolean;
  facilitiesDegraded: boolean;
  facilityDate?: string;
  retryFacilities: () => void;
  onUserPositionChange: (lat: number, lng: number, address?: string) => void;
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
  mode,
  onModeChange,
  displayName,
  onSaved,
  previousDestination,
  onNavigate,
  origin,
  locating,
  locationNotice,
  onUpdateOriginDestination,
  onDetectGps,
  onUserPositionChange,
  facilities,
  loadingFacilities,
  facilitiesDegraded, facilityDate,
  retryFacilities
}) => {
  const [typedStart, setTypedStart] = useState<string | null>(null);
  const [destination, setDestination] = useState<RouteStop>(previousDestination ?? { name: '' });
  const [searching, setSearching] = useState(false);
  const userPosition = origin?.coords;
  const address = origin?.address || (userPosition ? coordinates(userPosition) : '');
  const isDevice = origin?.source === 'device';
  const start = typedStart ?? (isDevice && !locationNotice ? `Current Location (${address})` : address);
  const canStart = Boolean(start.trim()) && !searching;
  const locate = () => {
    setTypedStart(null);
    onDetectGps();
  };
  const choosePoint = (lat: number, lng: number, name?: string) => {
    setTypedStart(null);
    onUserPositionChange(lat, lng, name);
  };

  // Build markers ONLY from real facilities — no invented safe zones or hazards.
  const mapMarkers = React.useMemo(() => {
    const items: MapMarkerItem[] = facilities.slice(0, 60).map((f, i) => ({
    id: f.id || `fac-${i}`,
    lat: f.lat,
    lng: f.lng,
    type: markerTypeFor(f.category),
    title: f.name || f.category,
    subtitle: f.category,
    ...(f.phone ? { phone: f.phone } : {})
  }));

  if (destination.coords) {
    items.push({
      id: 'destination', type: 'destination', title: destination.name,
      lat: destination.coords[0], lng: destination.coords[1]
    });
  }

    return items;
  }, [facilities, destination.coords, destination.name]);

  const policeCount = facilities.filter((f) => f.category === 'Police').length;
  const hospitalCount = facilities.filter((f) => f.category === 'Hospitals' || f.category === 'Clinics').length;

  const handleSwap = () => {
    setDestination(typedStart === null ? { name: address, coords: userPosition } : { name: typedStart });
    if (destination.coords) choosePoint(...destination.coords, destination.name);
    else setTypedStart(destination.name);
  };

  const submit = async (includeDestination: boolean) => {
    if (!canStart || (includeDestination && !destination.name.trim())) return;
    setSearching(true);
    try {
      const resolved = await onUpdateOriginDestination(typedStart?.trim() || '', includeDestination ? destination : undefined);
      if (resolved) setTypedStart(null);
    } finally {
      setSearching(false);
    }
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
        <div className="home-banner relative isolate overflow-hidden rounded-2xl bg-brand-900 p-4 text-white sm:p-6">
          <img src={journey} alt="" className="absolute inset-y-0 right-0 -z-20 h-full w-[76%] -scale-x-100 object-cover object-left" />
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#044b25_24%,rgba(0,95,37,.94)_49%,rgba(3,124,52,.12)_82%)]" />
          <p className="text-[clamp(1rem,5.1vw,1.3rem)] font-bold tracking-tight leading-[1.2] sm:text-2xl lg:text-xl xl:text-2xl">
            Your Safety.<br />Our Technology.<br />Your Confidence.
          </p>
          <p className="mt-3 max-w-[56%] text-xs leading-relaxed sm:text-sm">Compare routes and find help along the way.</p>
        </div>

        <section data-purpose="route-search-card" aria-label="Plan a route" className="space-y-3">
          <TravelModes value={mode} onChange={onModeChange} disabled={searching} />
          <div className="relative rounded-2xl border border-slate-200 bg-white focus-within:border-brand-700">
            <PlaceInput
              field="origin"
              value={start}
              near={userPosition}
              resolved={typedStart === null}
              disabled={searching}
              onChange={setTypedStart}
              onSelect={place => choosePoint(...place.coords, place.name)}
              onSubmit={() => { if (typedStart?.trim()) submit(false); }}
            >
              {typedStart?.trim() && (
                <button type="button" onClick={() => submit(false)} disabled={searching} className="px-1 text-xs font-bold text-brand-700">Set</button>
              )}
              <button type="button" onClick={locate} disabled={locating || searching} aria-label="Locate me" title="Use my GPS location"
                className="flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-brand-50">
                {locating ? <LoaderCircle size={19} className="animate-spin" /> : <LocateFixed size={20} />}
              </button>
            </PlaceInput>
            <div className="ml-4 mr-14 border-t border-slate-200" />
            <PlaceInput
              field="destination"
              value={destination.name}
              near={userPosition}
              resolved={!!destination.coords}
              disabled={searching}
              onChange={name => setDestination({ name })}
              onSelect={({ name, coords }) => setDestination({ name, coords })}
              onSubmit={() => submit(true)}
            />
            <button type="button" aria-label="Swap locations" onClick={handleSwap} disabled={searching}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100">
              <ArrowUpDown size={19} />
            </button>
          </div>
          {locationNotice && (
            <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <Info size={17} className="mt-0.5 shrink-0" />
              <span>{locationNotice} {origin && !isDevice ? 'Your selected point is still set.' : !origin ? 'Enter a starting point or tap the map.' : ''}</span>
            </div>
          )}
          <button type="button" onClick={() => submit(true)} disabled={!canStart || !destination.name.trim()} className="primary-action">
            {searching ? 'Searching…' : 'Find Routes'} <ArrowRight size={19} aria-hidden="true" />
          </button>
        </section>

        <button type="button" onClick={onSaved} className="flex min-h-11 w-full items-center justify-between border-b border-slate-200 text-sm font-semibold text-brand-800 hover:underline">
          My routes &amp; places <ChevronRight size={18} aria-hidden="true" />
        </button>
        <section aria-label="Nearby support" className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-950">Nearby support</h2>
            <button type="button" onClick={() => onNavigate('facilities')}
              className="flex items-center gap-1 py-2 text-sm font-semibold text-brand-700 hover:underline">
              View all <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          {origin && loadingFacilities ? <FacilitySkeleton compact /> : origin && facilities.length > 0 ? (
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
              {!origin ? <><Info size={18} /> Choose a starting point to see nearby support.</>
                : facilitiesDegraded ? <>
                  <Info className="shrink-0 text-amber-700" size={18} /> Nearby places are temporarily unavailable.
                  <button type="button" className="ml-auto font-semibold text-brand-800" onClick={retryFacilities}>Retry</button>
                </> : 'No mapped facilities found within 2.5 km.'}
            </div>
          )}
          <p className="text-xs text-slate-500">OpenStreetMap{facilityDate ? ' · ' + facilityDate : ''} · Within 2.5 km. {facilitiesDegraded && facilities.length ? 'Partial results.' : 'Coverage varies by area.'}</p>
        </section>
      </div>

      <section aria-label="Map" className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 p-3">
          <MapPin size={20} className="shrink-0 text-brand-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-bold text-slate-900">{address || (locating ? 'Finding your location…' : 'Choose a starting point')}</h2>
            <p className="text-xs text-slate-600">
              {!origin ? 'Allow device location or tap the map' : isDevice
                ? <>{locationNotice && 'Last known · '}<GpsStatus origin={origin} /></>
                : 'Selected starting point'}
              {origin?.address && <span className="block">{coordinates(origin.coords)}</span>}
            </p>
          </div>
          <button type="button" onClick={locate} disabled={locating} className="shrink-0 rounded-lg bg-brand-50 px-3 py-2.5 text-xs font-bold text-brand-800 hover:bg-brand-100">
            {locating ? 'Locating…' : 'Locate me'}
          </button>
        </div>
        <div className="relative z-0 min-h-[340px] flex-1 lg:min-h-[calc(100svh-14rem)]">
          <div className="absolute inset-0">
            <LeafletMap
              center={userPosition || OVERVIEW_CENTER}
              zoom={origin ? 16 : 4}
              userLabel={isDevice ? 'Device location' : 'Selected starting point'}
              onLocate={locate}
              accuracy={origin?.accuracy}
              userPosition={userPosition}
              markers={mapMarkers}
              fitDestination={destination.coords}
              showUserPulse={!!origin}
              draggableUser={true}
              onUserPositionChange={choosePoint}
              className="w-full h-full"
            />
          </div>
        </div>
        <p className="p-3 text-center text-xs text-slate-600">{origin ? 'Tap the map or drag the pin to change your starting point.' : 'Zoom in and tap the map to set your starting point.'}</p>
      </section>
    </div>
  );
};
