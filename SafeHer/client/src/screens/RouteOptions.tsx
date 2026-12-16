import React, { useState, useEffect } from 'react';
import { ArrowLeft, ArrowRight, Info, Map, MapPin, Search, ShieldCheck } from 'lucide-react';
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

const FACILITY_CELLS: { key: keyof RouteOption['facilities_count']; label: string }[] = [
  { key: 'police', label: 'Police' },
  { key: 'hospitals', label: 'Hospitals' },
  { key: 'pharmacies', label: 'Pharmacies' },
  { key: 'metro', label: 'Metro' }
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
  const recommended = routes.find(route => route.is_recommended) || routes[0];
  const [selectedRouteId, setSelectedRouteId] = useState<string>(recommended?.id || '');
  const [showMapPreview, setShowMapPreview] = useState(true);

  // New searches may reuse route IDs. Show the current recommendation first.
  useEffect(() => {
    setSelectedRouteId(recommended?.id || '');
  }, [recommended]);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) || recommended;
  const scoreKnown = selectedRoute?.safety_score != null;

  const destCoords = destination?.coords;
  const destName = destination?.name || 'your destination';

  const handleStartNav = (route: RouteOption) => {
    onSelectRouteForNavigation(route);
    onNavigate('navigation');
  };

  const Header = (
    <section className="mb-4 flex items-center justify-between gap-2">
      <button type="button" onClick={() => onNavigate('home')} aria-label="Modify Search"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-white text-slate-800 hover:bg-slate-50">
        <ArrowLeft size={20} />
      </button>
      <div className="min-w-0 flex-1 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Route Options</h1>
        {routes.length > 0 && (
          <p className="truncate text-sm text-slate-600" title={destName}>To {destName}</p>
        )}
      </div>
      {routes.length > 0 ? (
        <button type="button" aria-pressed={showMapPreview} title={showMapPreview ? 'Hide Route Map' : 'View Route on Map'}
          onClick={() => setShowMapPreview(!showMapPreview)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-white text-brand-800 aria-pressed:border-brand-200 aria-pressed:bg-brand-50">
          <Map size={20} />
        </button>
      ) : <span className="w-11" />}
    </section>
  );

  // --- Loading -------------------------------------------------------------
  if (routeStatus.loading) {
    return (
      <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
        {Header}
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <div className="inline-block w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-sm font-semibold text-slate-700">Calculating routes…</p>
          <p className="text-xs text-slate-400 mt-1">Finding roads and nearby safety facilities along the way.</p>
        </div>
      </div>
    );
  }

  // --- Routing unavailable (honest, no fabricated routes) ------------------
  if (!routeStatus.routingAvailable) {
    return (
      <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
        {Header}
        <div className="bg-white border border-amber-200 rounded-2xl p-10 text-center">
          <MapPin size={38} className="mx-auto mb-4 text-amber-700" />
          <h2 className="text-lg font-bold text-slate-900">Live routing is unavailable right now</h2>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            {routeStatus.message ||
              'Check your connection and try again in a moment.'}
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
      <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
        {Header}
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <Search size={38} className="mx-auto mb-4 text-brand-700" />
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
    <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
      {Header}

      {/* Safety-data-unavailable banner (honest) */}
      {!routeStatus.safetyAvailable && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-start gap-2">
          <span className="shrink-0">⚠️</span>
          <span>
            Some facility data is unavailable. The recommendation uses the shortest distance until all routes can be scored.
          </span>
        </div>
      )}

      <div role="group" aria-label="Compare routes" className="mb-4 flex gap-1.5 sm:gap-3">
        {routes.map(route => (
          <button
            key={route.id}
            type="button"
            aria-pressed={selectedRoute.id === route.id}
            onClick={() => setSelectedRouteId(route.id)}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-1 py-3 text-xs text-slate-700 transition hover:bg-brand-50 aria-pressed:border-brand-700 aria-pressed:bg-[#087529] aria-pressed:text-white sm:text-sm"
          >
            <span className="block font-bold max-[360px]:text-[11px]">{route.name}</span>
            <span className="mt-1 block">{route.duration_min} min<span className="hidden min-[400px]:inline"> · {route.distance_km.toFixed(1)} km</span></span>
          </button>
        ))}
      </div>

      <div className={showMapPreview ? 'grid gap-4 lg:grid-cols-[1.3fr_1fr]' : ''}>
        {showMapPreview && (
          <div className="relative z-0 min-h-[clamp(260px,36svh,440px)] overflow-hidden rounded-2xl border border-slate-200">
            <div className="absolute inset-0">
              <LeafletMap
                center={selectedRoute.coordinates[0] || userPosition}
                zoom={14}
                userPosition={userPosition}
                routeCoordinates={selectedRoute.coordinates}
                markers={previewMarkers}
                className="w-full h-full"
              />
            </div>
          </div>
        )}
        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-950">
              {selectedRoute.duration_min} min <span className="text-base font-medium text-slate-600">({selectedRoute.distance_km.toFixed(1)} km)</span>
            </h2>
            {selectedRoute.tag && (
              <span className="rounded-lg bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-800">{selectedRoute.tag}</span>
            )}
          </div>
          <p className="mt-1 break-words text-sm text-slate-600">{selectedRoute.tagline}</p>
          <div className="my-4 flex items-center gap-2 text-sm font-medium text-slate-800">
            <ShieldCheck className="text-brand-700" size={21} />
            Support score
            <strong className={`ml-auto font-bold ${scoreKnown ? 'text-base text-brand-800' : 'text-amber-800'}`}>{scoreKnown ? selectedRoute.safety_score + '/100' : 'Unavailable'}</strong>
          </div>
          <button onClick={() => handleStartNav(selectedRoute)} type="button" className="primary-action">
            Start Navigation <ArrowRight size={19} aria-hidden="true" />
          </button>
          {scoreKnown && (
            <section aria-label="Support along this route" className="mt-5 space-y-4">
              {selectedRoute.coverage_pct !== null && (
                <div>
                  <div className="mb-2 flex justify-between gap-2 text-xs text-slate-600">
                    <span>Route with nearby support</span>
                    <strong>{selectedRoute.coverage_pct}%</strong>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-600"
                      style={{ width: Math.max(0, Math.min(100, selectedRoute.coverage_pct)) + '%' }} />
                  </div>
                </div>
              )}
              <dl className="grid grid-cols-4 gap-1 text-center">
                {FACILITY_CELLS.map(cell => (
                  <div key={cell.key} className="flex flex-col-reverse items-center">
                    <dt className="text-[11px] text-slate-600">{cell.label}</dt>
                    <dd className="text-lg font-bold text-slate-900">{selectedRoute.facilities_count[cell.key]}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap justify-between gap-1 text-xs text-slate-600">
                {selectedRoute.nearest_police_m !== null && <span>Nearest police station {Math.round(selectedRoute.nearest_police_m)} m</span>}
                {selectedRoute.nearest_hospital_m !== null && <span>Nearest hospital {Math.round(selectedRoute.nearest_hospital_m)} m</span>}
              </div>
            </section>
          )}
        </article>
      </div>
      <footer className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-slate-600">
        <Info size={16} className="mt-0.5 shrink-0 text-brand-700" />
        <div>
          <p>{routeStatus.disclaimer || 'OpenStreetMap shows nearby facilities. Route scores are a guide only.'}</p>
          <button type="button" onClick={() => onNavigate('facilities')} className="py-3 font-semibold text-brand-800 hover:underline">
            Explore Nearby Facilities
          </button>
        </div>
      </footer>
    </div>
  );
};
