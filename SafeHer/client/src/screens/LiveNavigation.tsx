import React, { useEffect, useRef, useState } from 'react';
import { ListOrdered, Volume2, X } from 'lucide-react';
import { RouteOption, ScreenType } from '../types';
import { routePresentation, useMobileRouteLayout } from '../routePresentation';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface LiveNavigationProps {
  onNavigate: (screen: ScreenType) => void;
  activeRoute: RouteOption;
  userPosition: [number, number];
  isSimulating: boolean;
  onToggleSimulation: () => void;
  destination?: { name: string; coords: [number, number] };
}

export const LiveNavigation: React.FC<LiveNavigationProps> = ({
  onNavigate,
  activeRoute,
  userPosition,
  isSimulating,
  onToggleSimulation,
  destination
}) => {
  const stepsDialog = useRef<HTMLDialogElement>(null);
  const [voiceError, setVoiceError] = useState(false);
  const canSpeak = typeof window.SpeechSynthesisUtterance === 'function' && !!window.speechSynthesis;
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  function readDirection(text: string) {
    try {
      window.speechSynthesis.cancel();
      setVoiceError(false);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onerror = e => {
        if (e.error !== 'canceled' && e.error !== 'interrupted') setVoiceError(true);
      };
      window.speechSynthesis.speak(utterance);
    } catch { setVoiceError(true); }
  }

  const mobile = useMobileRouteLayout();
  const routeView = routePresentation(activeRoute, mobile);
  const destCoords =
    destination?.coords ||
    activeRoute.coordinates[activeRoute.coordinates.length - 1] ||
    [userPosition[0], userPosition[1]];
  const destName = destination?.name || 'your destination';

  // Real metrics from the computed route (no fabricated remaining distance/ETA).
  const distanceLabel = `${activeRoute.distance_km.toFixed(1)} km`;
  const timeLabel = `${activeRoute.duration_min} min`;
  const nextStep = activeRoute.first_maneuver || `Head toward ${destName}`;
  const scoreKnown = activeRoute.safety_score !== null && activeRoute.safety_score !== undefined;

  // Only the real destination is pinned. We do not invent facility or hazard
  // markers along the route.
  const navMarkers: MapMarkerItem[] = [
    {
      id: 'dest-pin',
      lat: destCoords[0],
      lng: destCoords[1],
      type: 'destination',
      title: `Destination: ${destName}`
    }
  ];

  const handleEndNavigation = () => {
    if (window.confirm('End navigation and return home?')) {
      onNavigate('home');
    }
  };

  return (
    <div className="navigation-view relative w-full h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-5rem)] min-h-[420px] overflow-hidden bg-[#eaf1ec]">
      {/* Route map */}
      <div className="absolute inset-0 z-0">
        <LeafletMap
          center={userPosition}
          zoom={16}
          navigationView
          userPosition={userPosition}
          routeCoordinates={activeRoute.coordinates}
          routeColor={routeView.color}
          markers={navMarkers}
          showUserPulse={true}
          className="w-full h-full"
        />
      </div>

      <aside aria-label="Route directions"
        className="absolute top-3 left-3 right-3 z-20 sm:right-auto sm:max-w-[26rem] sm:left-6 sm:top-6">
        <div className="flex items-center gap-2 rounded-2xl bg-[#0b3d26] p-3 text-white shadow-lg sm:p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-emerald-200">First step · {destName}</p>
            <p className="mt-1 line-clamp-2 text-sm font-bold first-letter:uppercase sm:text-base">{nextStep}</p>
            {voiceError && <p className="text-xs" role="status">Audio unavailable</p>}
          </div>
          {canSpeak && <button type="button" aria-label="Read first direction aloud"
            onClick={() => readDirection(nextStep)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-900">
            <Volume2 size={22} />
          </button>}
          {activeRoute.steps?.length > 0 && <button type="button" aria-label="All directions"
            onClick={() => stepsDialog.current?.showModal()}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-900">
            <ListOrdered size={22} />
          </button>}
        </div>
      </aside>

      <dialog ref={stepsDialog} aria-labelledby="route-steps-title"
        className="m-auto max-h-[86dvh] w-[440px] max-w-[94vw] overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-black/50">
        <div className="sticky top-0 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id="route-steps-title" className="truncate font-bold">Directions to {destName}</h2>
            <p className="text-xs text-slate-600">Driving route · Review steps manually</p>
          </div>
          <button aria-label="Close directions" className="grid h-11 w-11 place-items-center"
            onClick={() => stepsDialog.current?.close()}><X size={20} /></button>
        </div>
        {voiceError && <p role="status" className="px-4 text-sm">Audio unavailable</p>}
        <ol className="divide-y divide-slate-100 px-4">
          {activeRoute.steps?.map((step, index) => (
            <li key={index} className="flex items-center gap-3 py-3 text-sm">
              <span className="font-semibold text-brand-700">{index + 1}</span>
              <div className="min-w-0 flex-1 break-words">
                <p className="first-letter:uppercase">{step.text}</p>
                {step.distance && <p className="text-xs text-slate-500">{step.distance}</p>}
              </div>
              {canSpeak && <button onClick={() => readDirection(step.text)}
                aria-label={`Read direction ${index + 1} aloud`}
                className="grid h-11 w-11 place-items-center text-brand-700"><Volume2 size={18} /></button>}
            </li>
          ))}
        </ol>
      </dialog>

      {/* Simulation Banner if GPS walking is on */}
      {isSimulating && (
        <div className="absolute top-4 right-4 z-20 bg-emerald-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-white"></span>
          Simulating Live Walk (broadcasting to recipients)
        </div>
      )}

      {/* BEGIN: BottomSafetyNavigationBar matching Stitch UI Screen 4 */}
      <div
        className="absolute bottom-11 sm:bottom-8 lg:bottom-10 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-4xl"
        data-purpose="trip-safety-bar"
      >
        <div className="trip-summary bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 p-3 sm:p-5 flex flex-col xl:flex-row items-center justify-between gap-2 xl:gap-4">
          {/* Left: Safest Route Label & Score Badge */}
          <div className="flex items-center gap-2 w-full xl:w-auto justify-between xl:justify-start">
            <div className="flex min-w-0 items-center space-x-2">
              <div className="shrink-0 w-8 h-8 rounded-lg bg-emerald-100 text-brand-700 flex items-center justify-center">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"></path>
                </svg>
              </div>
              <span className="text-sm sm:text-base leading-snug font-bold text-slate-800 tracking-tight">
                {!mobile && routeView.kind === 'support' ? 'Support Route' : routeView.name}
              </span>
              <span className="hidden sm:inline px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200 truncate max-w-[150px]">
                🏁 {destName}
              </span>
            </div>
            <span className="shrink-0 text-xs font-semibold text-slate-600">
              {scoreKnown ? `Support ${activeRoute.safety_score}/100` : 'Score unavailable'}
            </span>
          </div>

          {/* Center: Total distance & estimated time for the chosen route */}
          <div className="trip-totals flex items-center justify-center space-x-6 text-center w-full xl:w-auto py-1 border-t xl:border-t-0 xl:border-x border-slate-100 xl:px-6">
            <div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {distanceLabel} <span className="text-slate-400 font-normal mx-1">•</span> {timeLabel}
              </div>
              <div className="trip-caption text-xs font-medium text-slate-500 mt-0.5">
                Driving · Total<span> distance &amp; estimated time</span>
              </div>
            </div>
          </div>

          {/* Right: Actions */}
          {/* Privacy: live-location sharing lives ONLY in SOS → Trusted Contacts,
              so no share button is shown on the navigation screen. */}
          <div className="trip-end w-full xl:w-auto flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleEndNavigation}
              className="w-full xl:w-auto bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-semibold text-xs sm:text-sm px-5 py-3 rounded-xl sm:rounded-2xl shadow-md hover:shadow-lg transition-all text-center flex items-center justify-center space-x-2"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <rect height="12" rx="2" width="12" x="6" y="6"></rect>
              </svg>
              <span>End Navigation</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
