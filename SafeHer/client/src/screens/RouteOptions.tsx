import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Info, Map, MapPin, Search, ShieldCheck } from 'lucide-react';
import { RouteOption, RoutePriority, ScreenType, TravelMode, RouteResult } from '../types';
import { TravelModes, travelModes } from '../components/TravelModes';
import { RouteMatchNotice } from '../components/RouteMatchNotice';
import { compareRoutes, priorityNames } from '../services/routePriorities';
import { RouteCard } from '../components/RouteCard';
import { routeMotionEnabled } from '../routeMotion';
import { routePresentation, useMobileRouteLayout } from '../routePresentation';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface RouteOptionsProps {
  onSave: () => void;
  onNavigate: (screen: ScreenType) => void;
  routeStatus: RouteResult & { loading: boolean };
  mode: TravelMode;
  onModeChange: (mode: TravelMode) => void;
  onRetry: () => void;
  onSelectRouteForNavigation: (route: RouteOption) => void;
  userPosition: [number, number];
  destination?: { name: string; coords: [number, number] };
}

export const RouteOptions: React.FC<RouteOptionsProps> = ({
  onNavigate,
  mode,
  onModeChange,
  routeStatus,
  onRetry,
  onSave,
  onSelectRouteForNavigation,
  userPosition,
  destination
}) => {
  const { routes } = routeStatus;
  const mobile = useMobileRouteLayout();
  const mapPanel = useRef<HTMLDivElement>(null);
  const [replay, setReplay] = useState(0);
  const comparison = React.useMemo(() => compareRoutes(routeStatus), [routeStatus]);
  const { choices, paths, matches, notice, extras } = comparison;
  const [picked, setPicked] = useState<{ id: string; priority?: RoutePriority; seenNotice: string } | null>(null);
  const [showMapPreview, setShowMapPreview] = useState(true);

  // A scoring update may arrive after a user chose Fastest or Shortest.
  // Preserve both the path and the chosen label, even if they share geometry.
  useEffect(() => {
    if (routeStatus.loading) setPicked(null);
  }, [routeStatus.loading]);
  const chosen = choices.find(c => c.kind === picked?.priority && c.path?.id === picked?.id)
    ?? choices.find(c => c.path && c.path.id === picked?.id);
  const extra = extras.find(r => r.id === picked?.id);
  const activeChoice = chosen ?? (extra ? undefined : choices.find(c => c.path));
  const selectedPath = activeChoice?.path ?? extra;
  const selectedRoute = activeChoice?.route
    ? { ...activeChoice.route, priority: activeChoice.kind } : extra;
  const alternatives = React.useMemo(() => paths.filter(r => r !== selectedPath).map(r => ({
    id: r.id, coordinates: r.coordinates,
    color: routePresentation({ ...r, priority: choices.find(c => c.path === r)?.kind }).color
  })), [paths, choices, selectedPath]);
  const scoreKnown = selectedRoute?.safety_score != null;

  const destCoords = destination?.coords;
  const destName = destination?.name || 'your destination';

  function viewRoute(route: RouteOption, priority?: RoutePriority) {
    setPicked({ id: route.id, priority, seenNotice: notice });
    setShowMapPreview(true);
    setReplay(n => n + 1);
    requestAnimationFrame(() => {
      const panel = mapPanel.current;
      if (!panel) return;
      const bounds = panel.getBoundingClientRect();
      if (bounds.bottom > window.innerHeight - (mobile ? 64 : 0) || bounds.top < 80) {
        const reduceMotion = window.matchMedia('(min-width: 1024px)').matches || !routeMotionEnabled();
        panel.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: mobile && bounds.height > window.innerHeight - 160 ? 'start' : 'nearest' });
      }
    });
  }

  const Header = (
    <section className="trip-header mb-4">
      <button type="button" onClick={() => onNavigate('home')} aria-label="Modify Search"
        className="grid h-11 w-11 shrink-0 scroll-mt-24 place-items-center rounded-xl border bg-white text-slate-800 hover:bg-slate-50">
        <ArrowLeft size={20} />
      </button>
      <div className="trip-title min-w-0 flex-1 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Route Options</h1>
        {destination && (
          <p className="truncate text-sm text-slate-600" title={destName}>To {destName}</p>
        )}
      </div>
      {notice && picked?.seenNotice !== notice && <RouteMatchNotice key={notice} message={notice} />}
      {destination && <TravelModes value={mode} onChange={onModeChange} />}
      {routes.length > 0 ? (
        <button type="button" aria-pressed={showMapPreview} title={showMapPreview ? 'Hide Route Map' : 'View Route on Map'}
          onClick={() => setShowMapPreview(!showMapPreview)}
          className="trip-map-button grid h-11 w-11 shrink-0 scroll-mt-24 place-items-center rounded-xl border bg-white text-brand-800 aria-pressed:border-brand-200 aria-pressed:bg-brand-50">
          <Map size={20} />
        </button>
      ) : <span className="trip-map-button w-11" />}
    </section>
  );

  // --- Loading -------------------------------------------------------------
  if (routeStatus.loading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:px-6">
        {Header}
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <div className="inline-block w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p role="status" className="text-sm font-semibold text-slate-700">Finding {travelModes[mode].title.toLowerCase()} routes…</p>
          <p className="text-xs text-slate-600 mt-1">Finding roads and nearby safety facilities along the way.</p>
        </div>
      </div>
    );
  }

  // --- Routing unavailable (honest, no fabricated routes) ------------------
  if (!routeStatus.routingAvailable) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:px-6">
        {Header}
        <div role="status" className="bg-white border border-amber-200 rounded-2xl p-5 sm:p-10 text-center">
          <MapPin size={38} className="mx-auto mb-4 text-amber-700" />
          <h2 className="text-lg font-bold text-slate-900">{travelModes[mode].title} routes are unavailable</h2>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            {routeStatus.modeUnavailable
              ? mode === 'walk'
                ? 'We couldn’t confirm a pedestrian route. Driving directions may include roads without footpaths. Choose another travel mode or change the start or destination.'
                : 'We couldn’t verify directions for this travel mode. Choose another mode or edit your trip.'
              : routeStatus.message || 'Check your connection and try again in a moment.'}
          </p>
          {mode !== 'car' && destCoords && userPosition && (
            <p className="mt-4 text-sm text-slate-700">
              <a className="font-semibold text-brand-800 underline" target="_blank" rel="noopener noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&origin=${userPosition.join(',')}&destination=${destCoords.join(',')}&travelmode=${mode === 'walk' ? 'walking' : 'two-wheeler'}`}>
                Check {mode === 'walk' ? 'walking' : 'motorcycle'} routes in Google Maps
              </a>
              <span className="block text-xs">Opening this shares both points with Google. Confirm the travel mode there.</span>
            </p>
          )}
          {routeStatus.regionalRouting && <p className="mt-2 text-sm text-slate-700">
            Walking and motorcycle routes need connected streets in the same supported area. Try a nearby street entrance.{' '}
            <a href="/map-data" target="_blank" rel="noopener noreferrer" className="underline">View coverage</a>
          </p>}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={routeStatus.modeUnavailable && mode !== 'car' ? () => onModeChange('car') : onRetry}
              className="px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition"
            >
              {routeStatus.modeUnavailable && mode !== 'car' ? 'Find car routes' : 'Try again'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition"
            >
              Back to map
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- No destination chosen yet ------------------------------------------
  if (!selectedRoute) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 sm:px-6">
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

  const fastest = Math.min(...routes.map(r => r.duration_min));
  const shortest = Math.min(...routes.map(r => r.distance_km));
  const extraTime = selectedRoute.duration_min - fastest;
  const extraKm = selectedRoute.distance_km - shortest;
  const active = routePresentation(selectedRoute);
  return (
    <div className="mx-auto w-full max-w-[1440px] p-4 sm:px-6">
      {Header}
      {mode === 'two_wheeler' && <p className="mb-4 text-sm text-slate-600">
        Motorcycle directions use mapped access rules. Follow local restrictions and road signs.
      </p>}
      {routes.some(r => r.data_complete === false && r.facilities_available) && (
        <p className="mb-4 text-sm text-amber-800">Nearby counts are estimates based on samples along the route.</p>
      )}
      {routeStatus.regionalRouting && <p className="mb-3 text-xs text-slate-600">
        {routeStatus.regionalRouting.region} streets · <a href="/map-data" target="_blank" rel="noopener noreferrer" className="underline">© OpenStreetMap contributors</a> · {routeStatus.regionalRouting.asOf} · Estimated times without live traffic.
      </p>}
      <p className="mb-3 text-sm text-slate-600">
        {paths.length === 1 ? 'One route found for this trip' :
          routeStatus.scoringPending ? 'Checking support along each route…' :
          !comparison.winners.support ? 'Support data is incomplete. Compare travel times and distances instead.' :
          '“Safest” compares mapped support per kilometre and how much of the route is near help. No route is guaranteed safe.'}
      </p>
      <div className="trip-list" role="group" aria-label="Compare routes">
        {choices.map(({ kind, path }) => {
          const shared = matches.filter(m => m.path === path && m.kind !== kind);
          return (
            <RouteCard key={kind} priority={kind} route={path} pending={routeStatus.scoringPending}
              single={paths.length === 1} selected={activeChoice?.kind === kind}
              shared={shared.length === 2 ? 'All three share this path' : shared.length ? 'Same path as ' + priorityNames[shared[0].kind] : undefined}
              onSelect={() => path && viewRoute(path, kind)} />
          );
        })}
      </div>
      {extras.length > 0 && (
        <div role="group" aria-label="Other paths" className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Other paths</span>
          {extras.map((r, i) => (
            <button key={r.id} type="button" aria-pressed={selectedPath === r}
              className="min-h-11 rounded-xl border bg-white px-3 text-xs font-semibold text-brand-800 aria-pressed:border-brand-700 aria-pressed:bg-brand-50"
              onClick={() => viewRoute(r)}>
              Alternative {i + 1} · {r.distance_km.toFixed(2)} km · {r.duration_min} min
            </button>
          ))}
        </div>
      )}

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
                alternatives={alternatives}
                onAlternative={id=>{ const r=paths.find(item=>item.id===id); if(r) viewRoute(r); }}
                routeColor={active.color}
                routeReplay={replay}
                markers={previewMarkers}
                className="w-full h-full"
              />
            </div>
          </div>
        )}
        <article className={`flex min-w-0 flex-col justify-center rounded-2xl border border-slate-200 bg-white p-5 ${showMapPreview ? '' : 'lg:col-span-2'}`}>
          <div key={activeChoice?.kind ?? selectedRoute.id} className="trip-detail" aria-live="polite">
            <h2 className="text-base font-bold tracking-tight text-slate-950">{active.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{travelModes[mode].title} · {selectedRoute.duration_min} min · {selectedRoute.distance_km.toFixed(1)} km</p>
            {(selectedRoute.snapMeters || 0) > 35 && <p className="mt-2 text-xs text-amber-800">
              The mapped start or end is up to {selectedRoute.snapMeters} m from your pin. Check the entrance before leaving.
            </p>}
            {routes.length > 1 && (
              <p className="mt-1 text-xs text-slate-600">
                {extraTime > 0 ? '+' + extraTime + ' min vs fastest' : selectedRoute.fastest === false ? 'Within a minute of fastest' : 'Fastest time'}
                {' · '}
                {extraKm > 0 ? '+' + Number(extraKm.toFixed(2)) + ' km vs shortest' : selectedRoute.shortest === false ? 'Similar distance' : 'Shortest distance'}
              </p>
            )}
            <div className="my-3 flex items-center gap-1.5 text-sm font-medium text-slate-800">
              <ShieldCheck className="text-brand-700" size={19} aria-hidden="true" />
              Support score
              <strong className={`ml-auto font-bold ${scoreKnown ? 'text-base text-brand-800' : 'text-amber-800'}`}>{scoreKnown ? selectedRoute.safety_score + '/100' : 'Unavailable'}</strong>
            </div>
            {selectedRoute.coverage_pct != null && (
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
                {selectedRoute.nearest_police_m != null && <span>Nearest police station {Math.round(selectedRoute.nearest_police_m)} m from route</span>}
                {selectedRoute.nearest_hospital_m != null && <span>Nearest hospital {Math.round(selectedRoute.nearest_hospital_m)} m from route</span>}
              </div>
            )}
          </div>
          <button onClick={() => onSelectRouteForNavigation(selectedRoute)} type="button" className="primary-action mt-4">
            Start Navigation <ArrowRight size={19} aria-hidden="true" />
          </button>
          <button type="button" onClick={onSave} className="mt-1 min-h-11 text-sm font-semibold text-brand-800 hover:underline">Save route or place</button>
        </article>
      </div>
    </div>
  );
};
