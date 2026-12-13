import React, { useState, useEffect, useRef } from 'react';
import { Facility, ScreenType } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { api } from '../services/api';

interface NearbyFacilitiesProps {
  facilities: Facility[];
  onNavigate: (screen: ScreenType) => void;
  onSelectDestination: (destName: string, destCoords?: [number, number]) => void;
  userPosition: [number, number];
  currentAddress?: string;
  onDetectGps?: () => void;
  onUserPositionChange?: (lat: number, lng: number, address?: string) => void;
}

const CATEGORIES = [
  'All', 'Police', 'Hospitals', 'Metro', 'Railway', 'Pharmacies', 'Petrol Stations', 'Clinics', 'Bus Stops'
];

export const NearbyFacilities: React.FC<NearbyFacilitiesProps> = ({
  facilities: initialFacilities,
  onNavigate,
  onSelectDestination,
  userPosition,
  currentAddress,
  onDetectGps,
  onUserPositionChange
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [facilities, setFacilities] = useState<Facility[]>(initialFacilities || []);
  const [loading, setLoading] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [activeFacilityId, setActiveFacilityId] = useState<string | null>(initialFacilities?.[0]?.id || null);
  const [routeWaypoints, setRouteWaypoints] = useState<[number, number][] | undefined>(undefined);
  const [isRouteActive, setIsRouteActive] = useState<boolean>(true);
  const [routeUnavailable, setRouteUnavailable] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch REAL facilities from OpenStreetMap whenever the location, category or
  // search changes (search is debounced). No fabricated data: on failure we
  // show an honest "unavailable" notice and keep the list empty.
  useEffect(() => {
    const [lat, lng] = userPosition;
    if (typeof lat !== 'number' || typeof lng !== 'number') return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      const cleanCategory = selectedCategory.replace(/[^\w\s]/g, '').trim();
      const result = await api.getFacilities({
        lat,
        lng,
        category: cleanCategory === 'All' ? undefined : cleanCategory,
        search: searchQuery.trim() || undefined
      });
      setFacilities(result.facilities);
      setDegraded(result.degraded);
      setLoading(false);
      setActiveFacilityId((prev) =>
        prev && result.facilities.some((f) => f.id === prev) ? prev : result.facilities[0]?.id || null
      );
    }, 400);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [userPosition[0], userPosition[1], selectedCategory, searchQuery]);

  const activeFacility = facilities.find((f) => f.id === activeFacilityId) || facilities[0] || null;

  // Draw the REAL road route from the user to the active facility (OSRM). If
  // routing is unavailable we draw no line rather than a fake one.
  useEffect(() => {
    if (!activeFacility || !isRouteActive) {
      setRouteWaypoints(undefined);
      setRouteUnavailable(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const result = await api.calculateRoutes(
        userPosition,
        [activeFacility.lat, activeFacility.lng],
        activeFacility.name
      );
      if (cancelled) return;
      if (result.routingAvailable && result.routes[0]?.coordinates?.length) {
        setRouteWaypoints(result.routes[0].coordinates);
        setRouteUnavailable(false);
      } else {
        setRouteWaypoints(undefined);
        setRouteUnavailable(true);
      }
    })();
    return () => { cancelled = true; };
  }, [activeFacility?.id, userPosition[0], userPosition[1], isRouteActive]);

  const facilityMarkers: MapMarkerItem[] = facilities.map((f) => {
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
  });

  const handleDirections = (facility: Facility) => {
    onSelectDestination(facility.name, [facility.lat, facility.lng]);
    onNavigate('routes');
  };

  const selectFacility = (facilityId: string) => {
    setActiveFacilityId(facilityId);
    setIsRouteActive(true);
  };

  return (
    <div className="flex-1 flex overflow-hidden max-w-7xl w-full mx-auto p-3 sm:p-4 md:p-6 pb-20">
      <div className="bg-white w-full rounded-2xl shadow-xs border border-gray-200 overflow-hidden flex flex-col md:flex-row min-h-[640px] h-[calc(100vh-6.5rem)]">
        {/* Left directory panel */}
        <section className="w-full md:w-[48%] lg:w-[46%] flex flex-col border-b md:border-b-0 md:border-r border-gray-200 bg-white z-10">
          <div className="p-4 sm:p-5 pb-3">
            <h1 className="text-xl font-bold text-gray-900 tracking-tight mb-3">Nearby Facilities</h1>

            {/* Search */}
            <div className="relative rounded-xl shadow-xs">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <input
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-10 pr-4 text-sm text-gray-800 placeholder-gray-400 focus:bg-white focus:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-700 transition"
                placeholder="Search nearby places or hospitals..."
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

          {/* Live GPS strip */}
          <div className="px-4 sm:px-5 py-2.5 bg-emerald-50/80 border-y border-emerald-100 flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 truncate text-emerald-950 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-ping shrink-0"></span>
              <span className="truncate font-semibold">
                Live GPS: <strong className="text-emerald-950 font-bold">{currentAddress || 'Acquiring GPS...'}</strong> ({userPosition[0].toFixed(4)}°, {userPosition[1].toFixed(4)}°)
              </span>
            </div>
            <button
              type="button"
              onClick={onDetectGps}
              className="text-[10px] text-emerald-800 bg-emerald-100/90 hover:bg-emerald-200 px-2.5 py-1 rounded-full font-bold uppercase shrink-0 transition flex items-center gap-1 cursor-pointer shadow-2xs"
              title="Refresh live GPS fix"
            >
              🎯 Live GPS
            </button>
          </div>

          {/* Facility list */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-6 space-y-3 custom-scroll">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              <span>
                {loading ? 'Searching…' : `Showing ${facilities.length} ${selectedCategory === 'All' ? 'facilities' : selectedCategory}`}
              </span>
              <span className="text-[10px] text-emerald-700 font-bold lowercase bg-emerald-50 px-2 py-0.5 rounded-full">from OpenStreetMap</span>
            </div>

            {degraded && !loading && (
              <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4">
                ⚠️ Live facility data is temporarily unavailable. The emergency hotlines in SOS &amp; Safety still work.
              </div>
            )}

            {loading ? (
              <div className="text-center py-10 text-slate-400 text-sm">
                <div className="inline-block w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mb-2"></div>
                <div>Finding real facilities near you…</div>
              </div>
            ) : facilities.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-sm">
                {degraded ? 'No facility data available right now.' : 'No facilities of this type were found nearby. Try another category or move the map pin.'}
              </div>
            ) : (
              facilities.map((facility) => {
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
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">24/7 OPEN</span>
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

                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-500">
                        {facility.is_open_24_7 === true ? (
                          <><span className="w-2 h-2 rounded-full bg-emerald-500"></span><span>Open 24/7</span></>
                        ) : (
                          <span className="text-slate-400">Hours not listed</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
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
          </div>
        </section>

        {/* Right map panel */}
        <section className="flex-1 relative h-64 md:h-auto overflow-hidden bg-slate-100">
          <div className="absolute top-4 right-4 z-20">
            <button
              type="button"
              onClick={onDetectGps}
              className="px-3 py-2 bg-white/95 hover:bg-white text-emerald-950 font-bold rounded-xl shadow-lg border border-slate-200 text-xs flex items-center gap-1.5 backdrop-blur-md transition hover:scale-105 cursor-pointer"
              title="Center Map to Live GPS"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping"></span>
              🎯 Center Live GPS
            </button>
          </div>

          <LeafletMap
            center={activeFacility ? [activeFacility.lat, activeFacility.lng] : userPosition}
            zoom={15}
            userPosition={userPosition}
            routeCoordinates={isRouteActive ? routeWaypoints : undefined}
            markers={facilityMarkers}
            onMarkerClick={(m) => selectFacility(m.id)}
            draggableUser={true}
            onUserPositionChange={(lat, lng) => onUserPositionChange?.(lat, lng)}
            onMapClick={(lat, lng) => onUserPositionChange?.(lat, lng)}
            className="w-full h-full"
          />

          {/* Active facility HUD */}
          {activeFacility && isRouteActive && (
            <div className="absolute top-4 left-4 z-20 bg-white/95 backdrop-blur-md p-3.5 rounded-2xl shadow-xl border border-emerald-200 max-w-sm animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 uppercase tracking-wider mb-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                    <span>Route from your location</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">{activeFacility.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeFacility.distance_km} km away
                    {routeUnavailable && <span className="text-amber-600"> • live route unavailable</span>}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRouteActive(false)}
                  className="text-slate-400 hover:text-slate-700 text-lg leading-none p-1 cursor-pointer"
                  title="Clear Route"
                >
                  &times;
                </button>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDirections(activeFacility)}
                  className="flex-1 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition flex items-center justify-center gap-1.5"
                >
                  ▶ Start Navigation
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
