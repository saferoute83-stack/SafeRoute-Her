import React, { useState, useEffect } from 'react';
import { RouteOption, ScreenType } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface RouteStatus {
  loading: boolean;
  routingAvailable: boolean;
  safetyAvailable: boolean;
  disclaimer: string;
  message?: string;
}

interface RouteOptionsProps {
  onNavigate: (screen: ScreenType) => void;
  routes: RouteOption[];
  routeStatus: RouteStatus;
  onRetry: () => void;
  onSelectRouteForNavigation: (route: RouteOption) => void;
  userPosition: [number, number];
  destination?: { name: string; coords: [number, number] };
}

// Facilities we count along a route's corridor, with the colour used for the
// "present / absent" dot. Only real OpenStreetMap counts are shown.
const FACILITY_CELLS: { key: keyof RouteOption['facilities_count']; label: string; sub?: string; dot: string }[] = [
  { key: 'police', label: 'Police', sub: 'Stations', dot: 'bg-emerald-500' },
  { key: 'hospitals', label: 'Hospitals', dot: 'bg-rose-500' },
  { key: 'pharmacies', label: 'Pharmacies', dot: 'bg-teal-500' },
  { key: 'metro', label: 'Metro', sub: 'Transit', dot: 'bg-purple-500' }
];

export const RouteOptions: React.FC<RouteOptionsProps> = ({
  onNavigate,
  routes,
  routeStatus,
  onRetry,
  onSelectRouteForNavigation,
  userPosition,
  destination
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>(routes[0]?.id || '');
  const [showMapPreview, setShowMapPreview] = useState(false);

  // Keep the selection valid as routes change (new search / retry).
  useEffect(() => {
    if (routes.length && !routes.some((r) => r.id === selectedRouteId)) {
      setSelectedRouteId(routes[0].id);
    }
  }, [routes, selectedRouteId]);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) || routes[0];

  const destCoords = destination?.coords;
  const destName = destination?.name || 'your destination';

  const handleStartNav = (route: RouteOption) => {
    onSelectRouteForNavigation(route);
    onNavigate('navigation');
  };

  const handleViewOnMap = (route: RouteOption) => {
    setSelectedRouteId(route.id);
    setShowMapPreview(true);
  };

  const Header = (
    <section className="mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Route Options</h1>
        <p className="text-sm text-slate-500 mt-1">
          Live routes to <span className="font-semibold text-slate-700">{destName}</span> from OpenStreetMap.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
        >
          ← Modify Search
        </button>
        {routes.length > 0 && (
          <button
            type="button"
            onClick={() => setShowMapPreview(!showMapPreview)}
            className="px-4 py-2 text-xs font-semibold text-brand-700 bg-brand-50 border border-brand-200 rounded-xl hover:bg-brand-100 transition"
          >
            {showMapPreview ? 'Hide Route Map' : '🗺 Toggle Route Map'}
          </button>
        )}
      </div>
    </section>
  );

  // --- Loading -------------------------------------------------------------
  if (routeStatus.loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-grow w-full pb-24">
        {Header}
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <div className="inline-block w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-sm font-semibold text-slate-700">Calculating real road routes…</p>
          <p className="text-xs text-slate-400 mt-1">Finding roads and nearby safety facilities along the way.</p>
        </div>
      </div>
    );
  }

  // --- Routing unavailable (honest, no fabricated routes) ------------------
  if (!routeStatus.routingAvailable) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-grow w-full pb-24">
        {Header}
        <div className="bg-white border border-amber-200 rounded-2xl p-10 text-center">
          <div className="text-4xl mb-3">🧭</div>
          <h2 className="text-lg font-bold text-slate-900">Live routing is unavailable right now</h2>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            {routeStatus.message ||
              'The routing service could not be reached. We never show made-up routes, so please try again in a moment.'}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition"
            >
              Back to map
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- No destination chosen yet ------------------------------------------
  if (routes.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-grow w-full pb-24">
        {Header}
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="text-4xl mb-3">🔍</div>
          <h2 className="text-lg font-bold text-slate-900">Choose a destination</h2>
          <p className="text-sm text-slate-500 mt-2">
            Search for a place on the map to see live route options with nearby safety facilities.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="mt-6 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition"
          >
            Go to map
          </button>
        </div>
      </div>
    );
  }

  // Preview markers: ONLY the real destination. No invented facility pins.
  const previewMarkers: MapMarkerItem[] = destCoords
    ? [{ id: 'dest', lat: destCoords[0], lng: destCoords[1], type: 'destination', title: `Destination: ${destName}` }]
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-grow w-full pb-24">
      {Header}

      {/* Safety-data-unavailable banner (honest) */}
      {!routeStatus.safetyAvailable && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-start gap-2">
          <span className="shrink-0">⚠️</span>
          <span>
            Safety scores are unavailable for this search (the facility data service did not respond).
            The routes below are real; the recommended one is the shortest until scoring is back.
          </span>
        </div>
      )}

      {/* Interactive Map Preview (OpenStreetMap / Leaflet) */}
      {showMapPreview && selectedRoute && (
        <div className="mb-8 rounded-2xl overflow-hidden border border-slate-200 shadow-md h-[340px] relative animate-in fade-in duration-200">
          <LeafletMap
            center={selectedRoute.coordinates[0] || userPosition}
            zoom={14}
            userPosition={userPosition}
            routeCoordinates={selectedRoute.coordinates}
            markers={previewMarkers}
            className="w-full h-full"
          />
          <div className="absolute top-3 left-3 z-20 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg shadow-sm text-xs font-semibold text-slate-800 border border-slate-200">
            Previewing: <span className="text-brand-700">{selectedRoute.name}</span> ({selectedRoute.distance_km.toFixed(1)} km)
          </div>
        </div>
      )}

      {/* Route comparison cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {routes.map((route) => {
          const isRecommended = route.is_recommended;
          const scoreKnown = route.safety_score !== null;

          return (
            <article
              key={route.id}
              className={`bg-white rounded-2xl p-6 flex flex-col justify-between shadow-xs transition hover:shadow-md ${
                isRecommended
                  ? 'border-2 border-emerald-500/80 ring-2 ring-emerald-500/10'
                  : 'border border-slate-200'
              }`}
            >
              <div>
                {/* Title & Badge */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center space-x-2.5">
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white text-sm font-bold"
                      style={{ backgroundColor: route.color || '#0284c7' }}
                    >
                      {isRecommended ? '★' : '•'}
                    </span>
                    <h2 className="font-bold text-slate-900 leading-snug text-base">{route.name}</h2>
                  </div>
                  {route.tag && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-800 text-white tracking-wide shrink-0">
                      {route.tag}
                    </span>
                  )}
                </div>

                {/* Tagline */}
                <p className="text-xs text-slate-500 mb-5 pl-10.5">{route.tagline}</p>

                {/* Support coverage (real score + real map coverage %, or honest "unavailable") */}
                <div className="mb-5 rounded-xl bg-slate-50 border border-slate-100 px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Support coverage</div>
                      {scoreKnown ? (
                        <div className="text-2xl font-extrabold text-slate-900 leading-none mt-0.5">
                          {route.safety_score}
                          <span className="text-sm font-semibold text-slate-400">/100</span>
                        </div>
                      ) : (
                        <div className="text-sm font-semibold text-amber-600 mt-1">Unavailable</div>
                      )}
                    </div>
                    {scoreKnown && (route.nearest_police_m !== null || route.nearest_hospital_m !== null) && (
                      <div className="text-right text-[11px] text-slate-500 leading-tight">
                        {route.nearest_police_m !== null && (
                          <div>Nearest police: <strong>{Math.round(route.nearest_police_m)} m</strong></div>
                        )}
                        {route.nearest_hospital_m !== null && (
                          <div>Nearest hospital: <strong>{Math.round(route.nearest_hospital_m)} m</strong></div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Map coverage: real % of the route with a support facility within ~400 m */}
                  {scoreKnown && route.coverage_pct !== null && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                        <span>Map coverage</span>
                        <span className="font-bold text-slate-700">{route.coverage_pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.max(0, Math.min(100, route.coverage_pct))}%` }}
                        />
                      </div>
                      <p className="text-[9px] text-slate-400 mt-1">Share of the route with support nearby (OSM)</p>
                    </div>
                  )}
                </div>

                {/* Metrics Row */}
                <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 mb-5">
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"></circle>
                      <polyline points="12 6 12 12 14 14"></polyline>
                    </svg>
                    <div>
                      <span className="text-sm font-bold text-slate-800">{route.distance_km.toFixed(1)} km</span>
                      <span className="text-[11px] text-slate-400 block -mt-0.5">Distance</span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="13" r="8"></circle>
                      <path d="M12 9v4l2 2"></path>
                    </svg>
                    <div>
                      <span className="text-sm font-bold text-slate-800">{route.duration_min} mins</span>
                      <span className="text-[11px] text-slate-400 block -mt-0.5">Est. Time</span>
                    </div>
                  </div>
                </div>

                {/* Nearby facility counts along this route (real OSM counts) */}
                <div className="mb-6">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {FACILITY_CELLS.map((cell) => {
                      const count = route.facilities_count[cell.key] || 0;
                      return (
                        <div key={cell.key} className="flex flex-col items-center">
                          <div className="text-lg font-extrabold text-slate-800 leading-none">{scoreKnown ? count : '—'}</div>
                          <span className="text-[10px] text-slate-500 font-medium mt-1">{cell.label}</span>
                          {cell.sub && <span className="text-[9px] text-slate-400">{cell.sub}</span>}
                          <span className={`w-1.5 h-1.5 rounded-full mt-1 ${scoreKnown && count > 0 ? cell.dot : 'bg-slate-300'}`}></span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleStartNav(route)}
                  className="w-full bg-[#055a40] hover:bg-[#044732] text-white py-2.5 rounded-lg text-sm font-semibold transition shadow-xs flex items-center justify-center gap-2"
                >
                  <span>Start Live Navigation</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M5 12h14M12 5l7 7-7 7"></path>
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => handleViewOnMap(route)}
                  className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 rounded-lg text-xs font-medium transition"
                >
                  View Route on Map
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Disclaimer (honest about what the score means) */}
      <footer className="mt-10 bg-white border border-slate-200 rounded-xl py-3.5 px-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-start space-x-2">
            <svg className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M12 16v-4m0-4h.01"></path>
            </svg>
            <span>{routeStatus.disclaimer || 'Routes and facilities come from OpenStreetMap. Scores are a guide only — stay alert.'}</span>
          </div>
          <button
            onClick={() => onNavigate('facilities')}
            className="font-medium text-slate-800 hover:text-emerald-700 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-600 transition-colors whitespace-nowrap"
          >
            Explore Nearby Facilities
          </button>
        </div>
      </footer>
    </div>
  );
};
