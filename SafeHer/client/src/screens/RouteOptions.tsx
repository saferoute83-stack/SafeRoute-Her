import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Info, Map, MapPin, Search, ShieldCheck } from 'lucide-react';
import { RouteOption, ScreenType } from '../types';
import { RouteCard } from '../components/RouteCard';
import { routeMotionEnabled } from '../routeMotion';
import { routePresentation, useMobileRouteLayout } from '../routePresentation';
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

export const RouteOptions: React.FC<RouteOptionsProps> = ({
  onNavigate,
  routes,
  routeStatus,
  onRetry,
  onSelectRouteForNavigation,
  userPosition,
  destination
}) => {
  const mobile = useMobileRouteLayout();
  const mapPanel = useRef<HTMLDivElement>(null);
  const [replay, setReplay] = useState(0);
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

  function viewRoute(route: RouteOption) {
    setSelectedRouteId(route.id);
    setShowMapPreview(true);
    setReplay(n => n + 1);
    requestAnimationFrame(() => {
      const panel = mapPanel.current;
      if (!panel) return;
      const bounds = panel.getBoundingClientRect();
      if (bounds.bottom > window.innerHeight + 16 || bounds.top < 80) {
        const reduceMotion = window.matchMedia('(min-width: 1024px)').matches || !routeMotionEnabled();
        panel.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'nearest' });
      }
    });
  }

  const handleStartNav = (route: RouteOption) => {
    onSelectRouteForNavigation(route);
    onNavigate('navigation');
  };

  const Header = (
    <section className="mb-4 flex items-center justify-between gap-2">
      <button type="button" onClick={() => onNavigate('home')} aria-label="Modify Search"
        className="grid h-11 w-11 shrink-0 scroll-mt-24 place-items-center rounded-xl border bg-white text-slate-800 hover:bg-slate-50">
        <ArrowLeft size={20} />
      </button>
      <div className="min-w-0 flex-1 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Route Options</h1>
        {routes.length > 0 && (
          <p className="truncate text-sm text-slate-600" title={destName}>Driving · To {destName}</p>
        )}
      </div>
      {routes.length > 0 ? (
        <button type="button" aria-pressed={showMapPreview} title={showMapPreview ? 'Hide Route Map' : 'View Route on Map'}
          onClick={() => setShowMapPreview(!showMapPreview)}
          className="grid h-11 w-11 shrink-0 scroll-mt-24 place-items-center rounded-xl border bg-white text-brand-800 aria-pressed:border-brand-200 aria-pressed:bg-brand-50">
          <Map size={20} />
        </button>
      ) : <span className="w-11" />}
    </section>
  );

  // --- Loading -------------------------------------------------------------
  if (routeStatus.loading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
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
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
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
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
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

  const ordered = [...routes].sort((a, b) => routePresentation(a).order - routePresentation(b).order);
  const active = routePresentation(selectedRoute, mobile);
  return (
    <div className="mx-auto w-full max-w-[1440px] p-4 sm:px-6">
      {Header}
      {!routeStatus.safetyAvailable && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {routes.length === 1 ? 'Only one route found. ' : ''}Support scores can’t be compared right now.
        </p>
      )}
      <div className="trip-list" role="group" aria-label="Compare routes">
        {ordered.map(route => (
          <RouteCard mobile={mobile} key={route.id} route={route} selected={selectedRoute.id === route.id}
            onSelect={() => viewRoute(route)} />
        ))}
      </div>

      <details className="trip-info">
        <summary>
          <Info size={18} aria-hidden="true" />
          <span className="flex-1">Facility information is based on available map data and may be incomplete.</span>
          <span className="trip-learn">Learn more</span>
        </summary>
        <div className="px-4 pb-3 text-sm leading-relaxed">
          <p>{routeStatus.disclaimer || 'Scores reflect nearby services. They cannot guarantee your safety.'}</p>
          <button type="button" onClick={() => onNavigate('facilities')} className="pt-2 font-bold underline underline-offset-2">
            Explore nearby facilities
          </button>
        </div>
      </details>

      <div ref={mapPanel} className="grid scroll-mt-24 scroll-mb-20 gap-4 lg:scroll-mb-2 lg:grid-cols-[1.8fr_1fr]">
        {showMapPreview && (
          <div className="relative z-0 min-h-[clamp(238px,33svh,420px)] overflow-hidden rounded-2xl border border-slate-200">
            <div className="absolute inset-0">
              <LeafletMap
                center={selectedRoute.coordinates[0] || userPosition}
                zoom={14}
                userPosition={userPosition}
                routeCoordinates={selectedRoute.coordinates}
                routeColor={active.color}
                routeReplay={replay}
                markers={previewMarkers}
                className="w-full h-full"
              />
            </div>
          </div>
        )}
        <article className={`flex min-w-0 flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 ${showMapPreview ? '' : 'lg:col-span-2'}`}>
          <div key={selectedRoute.id} className="trip-detail" aria-live="polite">
            <h2 className="text-base font-bold tracking-tight text-slate-950">{active.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{selectedRoute.duration_min} min · {selectedRoute.distance_km.toFixed(1)} km</p>
            <div className="my-3 flex items-center gap-1.5 text-sm font-medium text-slate-800">
              <ShieldCheck className="text-brand-700" size={19} aria-hidden="true" />
              Support score
              <strong className={`ml-auto font-bold ${scoreKnown ? 'text-base text-brand-800' : 'text-amber-800'}`}>{scoreKnown ? selectedRoute.safety_score + '/100' : 'Unavailable'}</strong>
            </div>
            {scoreKnown && selectedRoute.coverage_pct != null && (
              <div>
                <div className="mb-1.5 flex justify-between gap-2 text-xs text-slate-600">
                  <span>Route with nearby support</span>
                  <strong>{selectedRoute.coverage_pct}%</strong>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="trip-meter h-full rounded-full bg-brand-600"
                    style={{ width: Math.max(0, Math.min(100, selectedRoute.coverage_pct)) + '%' }} />
                </div>
              </div>
            )}
            {scoreKnown && (
              <div className="mt-3 flex flex-wrap justify-between gap-1 text-xs text-slate-600">
                {selectedRoute.nearest_police_m != null && <span>Nearest police station {Math.round(selectedRoute.nearest_police_m)} m</span>}
                {selectedRoute.nearest_hospital_m != null && <span>Nearest hospital {Math.round(selectedRoute.nearest_hospital_m)} m</span>}
              </div>
            )}
          </div>
          <button onClick={() => handleStartNav(selectedRoute)} type="button" className="primary-action mt-4">
            Start Navigation <ArrowRight size={19} aria-hidden="true" />
          </button>
        </article>
      </div>
    </div>
  );
};
