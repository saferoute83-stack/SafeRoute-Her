import { GpsStatus, FacilitySkeleton } from '../components/TravelStatus';
import React, { useState, useEffect, useMemo } from 'react';
import { Facility, ScreenType, TravelMode } from '../types';
import { travelModes } from '../components/TravelModes';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { coordinates, OVERVIEW_CENTER, type Origin } from '../useDeviceLocation';
import { api } from '../services/api';

interface NearbyFacilitiesProps {
  mode: TravelMode;
  facilityDate?: string;
  facilities: Facility[];
  onNavigate: (screen: ScreenType) => void;
  onSelectDestination: (destName: string, destCoords?: [number, number]) => void;
  origin: Origin | null;
  locating: boolean;
  locationNotice: string;
  loading: boolean;
  degraded: boolean;
  onRetry: () => void;
  onDetectGps?: () => void;
  onUserPositionChange?: (lat: number, lng: number, address?: string) => void;
}

const CATEGORIES = [
  'All', 'Police', 'Hospitals', 'Metro', 'Railway', 'Pharmacies', 'Petrol Stations', 'Clinics', 'Bus Stops'
];

export const NearbyFacilities: React.FC<NearbyFacilitiesProps> = ({
  mode,
  facilities: initialFacilities, facilityDate,
  onNavigate,
  onSelectDestination,
  origin,
  locating,
  locationNotice,
  loading,
  degraded,
  onRetry,
  onDetectGps,
  onUserPositionChange
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const userPosition = origin?.coords;
  const facilities = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return initialFacilities.filter(f => (selectedCategory === 'All' || f.category === selectedCategory)
      && (!query || [f.name, f.address, f.category].some(value => value?.toLowerCase().includes(query))));
  }, [initialFacilities, selectedCategory, searchQuery]);
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24),[facilities]);
  const [activeFacilityId, setActiveFacilityId] = useState<string | null>(null);
  const [routeWaypoints, setRouteWaypoints] = useState<[number, number][] | undefined>(undefined);
  const [isRouteActive, setIsRouteActive] = useState<boolean>(true);
  const [finding, setFinding] = useState(false);
  const [routeUnavailable, setRouteUnavailable] = useState(false);

  const activeFacility = facilities.find((f) => f.id === activeFacilityId) || null;

  // Draw the REAL road route from the user to the active facility (OSRM). If
  // routing is unavailable we draw no line rather than a fake one.
  useEffect(() => {
    if (!userPosition || !activeFacility || !isRouteActive) {
      setFinding(false);
      setRouteWaypoints(undefined);
      setRouteUnavailable(false);
      return;
    }
    setFinding(true);
    const controller = new AbortController();
    setRouteWaypoints(undefined);
    setRouteUnavailable(false);
    (async () => {
      const result = await api.calculateRoutes(
        userPosition,
        [activeFacility.lat, activeFacility.lng],
        activeFacility.name, mode, controller.signal, 'directions'
      );
      if (controller.signal.aborted) return;
      setFinding(false);
      if (result.routingAvailable && result.routes[0]?.coordinates?.length) {
        setRouteWaypoints(result.routes[0].coordinates);
        setRouteUnavailable(false);
      } else {
        setRouteWaypoints(undefined);
        setRouteUnavailable(true);
      }
    })();
    return () => controller.abort();
  }, [activeFacility?.id, userPosition?.[0].toFixed(3), userPosition?.[1].toFixed(3), isRouteActive, mode]);

  const facilityMarkers = useMemo(() => facilities.filter((f,i)=>i<limit || f.id === activeFacilityId).map((f):MapMarkerItem => {
    let type: MapMarkerItem['type'] = 'pharmacy';
    const cat = (f.category || '').toLowerCase();
    if (cat.includes('police')) type = 'police';
    else if (cat.includes('hospital') || cat.includes('clinic')) type = 'hospital';
    else if (cat.includes('metro') || cat.includes('railway') || cat.includes('bus')) type = 'metro';
    return {
      id: f.id,
      lat: f.lat,
      lng: f.lng,
      title: f.name,
      subtitle: `${f.address ? f.address + ' • ' : ''}${f.distance_km} km away`,
      phone: f.phone || undefined,
      type
    };
  }), [facilities,limit,activeFacilityId]);

  const handleDirections = (facility: Facility) => {
    onSelectDestination(facility.name, [facility.lat, facility.lng]);
    onNavigate('routes');
  };

  const selectFacility = (facilityId: string) => {
    setActiveFacilityId(facilityId);
    setIsRouteActive(true);
  };

  return (
    <div className="flex-1 flex overflow-hidden max-w-7xl w-full mx-auto p-3 sm:p-4 md:p-6">
      <div className="bg-white w-full rounded-2xl shadow-xs border border-gray-200 overflow-hidden flex flex-col md:flex-row min-h-[740px] h-[calc(100dvh-9rem)] md:min-h-[640px] lg:h-[calc(100dvh-6.5rem)]">
        {/* Left directory panel */}
        <section className="min-h-0 flex-1 md:flex-none w-full md:w-[48%] lg:w-[46%] flex flex-col border-b md:border-b-0 md:border-r border-gray-200 bg-white z-10">
          <div className="p-4 sm:p-5 pb-3">
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">Nearby Facilities</h1>
            <p className="mb-3 text-xs text-slate-600">Within 2.5 km · Straight-line distance</p>

            {/* Search */}
            <div className="relative rounded-xl shadow-xs">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <input
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-800 placeholder-gray-400 focus:bg-white focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700 transition"
                aria-label="Search nearby facilities" placeholder="Search nearby places or hospitals..."
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Category pills */}
            <div className="flex items-center gap-2 overflow-x-auto pt-3 pb-1 no-scrollbar text-xs font-medium">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  aria-pressed={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full transition ${
                    selectedCategory === cat
                      ? 'bg-[#0B4734] text-white shadow-xs font-semibold'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                  type="button"
                >
                  {cat === 'Petrol Stations' ? '⛽ Petrol Stations' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-y border-emerald-100 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
            <div className="min-w-0"><span role="status">{locationNotice || (origin
              ? `${origin.source === 'device' ? 'Device location' : 'Starting point'} · ${origin.address || coordinates(origin.coords)}`
              : 'Choose a starting point on the map.')}</span>
            {origin?.source === 'device' && <div className="mt-1"><GpsStatus origin={origin} /></div>}</div>
            <button type="button" onClick={onDetectGps} disabled={locating}
              className="shrink-0 rounded-lg bg-emerald-100 px-3 py-2 font-semibold text-emerald-800">
              {locating ? 'Locating…' : 'Locate me'}
            </button>
          </div>

          {/* Facility list */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-6 space-y-3 custom-scroll">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 uppercase tracking-wider mb-2">
              <span>
                {loading ? 'Searching…' : `Showing ${facilities.length} ${selectedCategory === 'All' ? 'facilities' : selectedCategory}`}
              </span>
              <a href="/map-data" target="_blank" rel="noopener noreferrer" className="text-[10px] normal-case font-bold underline text-emerald-800">© OpenStreetMap contributors {facilityDate}</a>
            </div>

            {degraded && !loading && (
              <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4">
                {initialFacilities.length ? 'Partial results. Some places may be missing.' : 'Nearby places are temporarily unavailable.'}
                <button type="button" className="ml-2 font-semibold underline" onClick={onRetry}>Retry</button>
              </div>
            )}

            {loading ? (
              <FacilitySkeleton />
            ) : facilities.length === 0 ? (
              <div className="text-center py-10 text-slate-600 text-sm">
                {!origin ? <button type="button" className="font-semibold text-brand-800" onClick={() => onNavigate('home')}>Enter a starting address</button>
                  : !degraded && 'No matching places found nearby. Try another category or move the pin.'}
              </div>
            ) : (
              facilities.slice(0,limit).map((facility) => {
                const isActive = activeFacility?.id === facility.id && isRouteActive;
                return (
                  <article
                    key={facility.id}
                    onClick={() => selectFacility(facility.id)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer ${
                      isActive
                        ? 'border-emerald-600 bg-emerald-50/40 shadow-xs ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">{facility.category}</span>
                          {facility.is_open_24_7 === true && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">LISTED 24/7</span>
                          )}
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white">ACTIVE ROUTE</span>
                          )}
                        </div>
                        <h3 className="font-bold text-slate-900 text-sm leading-snug">{facility.name}</h3>
                        {facility.address && <p className="text-xs text-slate-500 mt-0.5">{facility.address}</p>}
                      </div>
                      <span className="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                        {facility.distance_km} km
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-500">
                        {facility.is_open_24_7 === true ? (
                          <><span className="w-2 h-2 rounded-full bg-emerald-500"></span><span>Listed as 24/7</span></>
                        ) : (
                          <span className="text-slate-600">{facility.opening_hours || 'Hours not listed'}</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {facility.phone && (
                          <a
                            href={`tel:${facility.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
                          >
                            📞 Call
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); selectFacility(facility.id); }}
                          className="px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition"
                        >
                          Show Route
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleDirections(facility); }}
                          className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition shadow-xs"
                        >
                          Directions
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
            {!loading && facilities.length > limit && (
              <button type="button" className="min-h-11 w-full rounded-xl border font-semibold text-brand-800" onClick={()=>setLimit(n=>n+24)}>
                Show more places ({facilities.length-limit} remaining)
              </button>
            )}
          </div>
        </section>

        {/* Right map panel */}
        <section className="h-72 shrink-0 md:h-auto md:flex-1 relative overflow-hidden bg-slate-100">
          <LeafletMap
            center={userPosition || OVERVIEW_CENTER}
            zoom={origin ? 15 : 4}
            accuracy={origin?.accuracy}
            userPosition={userPosition}
            showUserPulse={!!origin}
            userLabel={origin?.source === 'device' ? 'Device location' : 'Selected starting point'}
            onLocate={onDetectGps}
            routeCoordinates={isRouteActive ? routeWaypoints : undefined}
            markers={facilityMarkers}
            onMarkerClick={(m) => selectFacility(m.id)}
            draggableUser={true}
            onUserPositionChange={onUserPositionChange}
            className="w-full h-full"
          />

          {/* Active facility HUD */}
          {activeFacility && isRouteActive && (
            <div className="absolute top-16 left-4 right-16 md:right-4 z-20 bg-white/95 backdrop-blur-md p-2 md:p-3.5 rounded-2xl shadow-xl border border-emerald-200 max-w-sm animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="hidden md:flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 uppercase tracking-wider mb-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                    <span>Route from {origin?.source === 'device' ? 'your location' : 'selected starting point'}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">{activeFacility.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeFacility.distance_km} km away · {travelModes[mode].title}
                    {finding && <span role="status"> · Finding route…</span>}
                    {routeUnavailable && <span className="text-amber-600"> • live route unavailable</span>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRouteActive(false)}
                  className="text-slate-600 hover:text-slate-700 text-lg leading-none p-1 cursor-pointer"
                  title="Clear Route"
                >
                  &times;
                </button>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 hidden md:flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDirections(activeFacility)}
                  className="flex-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition flex items-center justify-center gap-1.5"
                >
                  Compare routes
                </button>
                <button
                  type="button"
                  onClick={() => handleDirections(activeFacility)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition"
                >
                  All Routes
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
