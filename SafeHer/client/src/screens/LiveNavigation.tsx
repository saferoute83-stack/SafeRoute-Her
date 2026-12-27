import { GpsStatus } from '../components/TravelStatus';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigation } from '../hooks/useNavigation';
import { formatDistance } from '../services/navEngine';
import type { Origin } from '../useDeviceLocation';
import { CircleCheck, LoaderCircle, Navigation, VolumeX, ChevronLeft, ChevronRight, ListOrdered, Square, Volume2, X } from 'lucide-react';
import type { RouteOption, RouteResult, ScreenType, TravelMode } from '../types';
import { routePresentation } from '../routePresentation';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';
import { DirectionIcon } from '../components/DirectionIcon';
import { travelModes } from '../components/TravelModes';

interface LiveNavigationProps {
  onArrival: () => void;
  onNavigate: (screen: ScreenType) => void;
  activeRoute: RouteOption;
  mode: TravelMode;
  origin: Origin | null;
  locationNotice: string;
  onLocate: () => void;
  onReroute: (result: RouteResult) => void;
  destination?: { name: string; coords: [number, number] };
}

export const LiveNavigation: React.FC<LiveNavigationProps> = ({
  onArrival, onNavigate, activeRoute, mode, origin, locationNotice, onLocate, onReroute, destination
}) => {
  const stepsDialog = useRef<HTMLDialogElement>(null);
  const [voiceError, setVoiceError] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [voice, setVoice] = useState(false);
  const nav = useNavigation({ route: activeRoute, mode, origin, locationNotice, destination, onReroute });
  useEffect(() => { if (nav.arrived) onArrival(); }, [nav.arrived]);
  const userPosition = origin?.coords;
  const positionLabel = origin?.source === 'device' ? (nav.problem ? 'Last device location' : 'Device location') : 'Selected starting point';
  useEffect(() => { setPreview(null); stepsDialog.current?.close(); }, [activeRoute]);
  const [departure] = useState(() => Date.now());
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

  function selectStep(next: number) {
    window.speechSynthesis?.cancel();
    setVoiceError(false);
    setPreview(next);
    stepsDialog.current?.close();
  }

  function openSteps() {
    const dialog = stepsDialog.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('[aria-current="step"]')?.focus({ preventScroll: true });
    dialog?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'center' });
  }

  const routeView = routePresentation(activeRoute);
  const { title, icon: ModeIcon } = travelModes[mode];
  const destCoords = destination?.coords || activeRoute.coordinates[activeRoute.coordinates.length - 1];
  const destName = destination?.name || 'your destination';
  const navMarkers: MapMarkerItem[] = destCoords ? [{
    id: 'dest-pin', lat: destCoords[0], lng: destCoords[1],
    type: 'destination', title: 'Destination: ' + destName
  }] : [];

  // The selected instruction is a manual preview. Browsing it never advances
  // the GPS marker or changes the actual trip estimates.
  const steps = activeRoute.steps?.length ? activeRoute.steps :
    activeRoute.first_maneuver ? [{ text: activeRoute.first_maneuver, distance: undefined }] : [];
  const index = Math.min(preview ?? nav.stepIndex, Math.max(0, steps.length - 1));
  const step = steps[index];
  const guiding = preview === null && !!nav.live && nav.hasLengths;
  const at = nav.live ? origin!.timestamp! : departure;
  const eta = nav.arrived ? 0 : nav.live?.etaMin ?? activeRoute.duration_min;
  const arrival = new Date(at + eta * 60000);
  const remaining = nav.arrived ? 0 : nav.live?.remainingM;
  const distance = remaining == null ? activeRoute.distance_km.toFixed(1) + ' km'
    : remaining < 1000 ? remaining + ' m' : formatDistance(remaining);
  const instruction = nav.arrived ? 'You have arrived at your destination.' :
    nav.offRoute || nav.mappedEndOnly ? nav.notice : step?.text || 'Directions unavailable';
  const spokenCue = nav.arrived || nav.offRoute || nav.mappedEndOnly ? instruction :
    guiding && step ? (nav.turnDistance ? 'In ' + nav.turnDistance + ', ' : '') + step.text : '';
  const approaching = Boolean(nav.turnDistance);
  useEffect(() => {
    if (voice && spokenCue) readDirection(spokenCue);
    else if (!voice || nav.problem) window.speechSynthesis?.cancel();
    // Speak once per turn or approach, rather than once per GPS update.
  }, [voice, activeRoute, guiding, index, approaching, nav.arrived, nav.offRoute, nav.notice]);
  const arrivalLabel = arrival.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const arrivalDate = arrival.toDateString() !== new Date(at).toDateString()
    ? arrival.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';

  return (
    <div className="navigation-view flex min-h-[420px] flex-col bg-white">
      <h1 className="sr-only">Navigation to {destName}</h1>
      <aside aria-label="Route directions" className="directions-bar bg-[#064733] text-white">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 sm:h-14 sm:w-14">
            {nav.arrived ? <CircleCheck className="arrival-check text-emerald-100" size={32} aria-hidden="true" />
              : nav.recalculating ? <LoaderCircle className="routing-progress" size={30} aria-hidden="true" />
              : nav.offRoute ? <Navigation size={26} aria-hidden="true" />
              : <DirectionIcon text={step?.text || ''} size={32} />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-emerald-100">
              {nav.arrived || nav.offRoute ? destName : step ? <>
                {guiding ? (nav.turnDistance ? 'In ' + nav.turnDistance : 'Live') : 'Preview'} · Step {index + 1} of {steps.length}
                {!guiding && step.distance && step.distance !== '0 m' && ' · ' + step.distance + ' on this leg'}
              </> : 'Route overview'}
            </p>
            <p role="status" className="mt-0.5 line-clamp-2 break-words text-base font-bold leading-tight first-letter:uppercase sm:text-xl">
              {instruction}
            </p>
            {nav.problem && !nav.arrived && <button type="button" className="text-left text-xs underline" onClick={onLocate}>{nav.problem} · Use GPS</button>}
            {nav.canRetry && <button type="button" className="min-h-11 text-sm underline" onClick={nav.recalculate}>Retry route</button>}
            {voiceError && <p className="text-xs">Audio unavailable</p>}
            {origin?.source === 'device' && !nav.arrived && (
              <div className="mt-1 text-xs text-emerald-100" aria-live="off"><GpsStatus origin={origin} /></div>
            )}
          </div>
        </div>
        {step && !nav.arrived && !nav.offRoute && (
          <div className="direction-controls flex items-center gap-1">
            <button type="button" aria-label="All directions" onClick={openSteps}>
              <ListOrdered size={20} aria-hidden="true" /> All steps
            </button>
            {canSpeak && <button type="button" title="Read current direction aloud" aria-label="Read current direction aloud"
              onClick={() => readDirection(spokenCue || step.text)}><Volume2 size={20} /></button>}
            {canSpeak && guiding && (
              <button type="button" aria-pressed={voice} aria-label="Automatic voice guidance"
                title={voice ? 'Mute directions' : 'Enable voice guidance'} onClick={() => setVoice(!voice)}>
                {voice ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            )}
            {preview != null && nav.live && nav.hasLengths && (
              <button type="button" className="px-2 text-xs" onClick={() => setPreview(null)}>Live</button>
            )}
            {steps.length > 1 && <>
              <button type="button" aria-label="Previous step" disabled={index === 0}
                onClick={() => selectStep(index - 1)}><ChevronLeft /></button>
              <button type="button" aria-label="Next step" disabled={index === steps.length - 1}
                onClick={() => selectStep(index + 1)}><ChevronRight /></button>
            </>}
          </div>
        )}
        {steps.length > 1 && (nav.live || nav.arrived) && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15" aria-hidden="true">
            <div className="h-full bg-emerald-300" style={{ width: (nav.arrived ? 100 : nav.live && nav.live.totalM ? nav.live.alongM / nav.live.totalM * 100 : 0) + '%' }} />
          </div>
        )}
      </aside>

      <dialog ref={stepsDialog} aria-labelledby="route-steps-title"
        className="m-auto max-h-[86dvh] w-[460px] max-w-[94vw] overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-black/50">
        <div className="sticky top-0 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 id="route-steps-title" className="truncate font-bold">Directions to {destName}</h2>
            <p className="text-xs text-slate-600">{title} · Select a step to preview it</p>
          </div>
          <button type="button" aria-label="Close directions" className="grid h-11 w-11 place-items-center"
            onClick={() => stepsDialog.current?.close()}><X size={20} /></button>
        </div>
        {voiceError && <p role="status" className="px-4 text-sm">Audio unavailable</p>}
        <ol className="divide-y divide-slate-100 p-2">
          {steps.map((item, i) => (
            <li key={i} className={'flex items-center gap-1 rounded-xl px-2 text-sm ' + (i === index ? 'bg-brand-50' : '')}>
              <button type="button" aria-current={i === index ? 'step' : undefined}
                className="flex min-h-14 min-w-0 flex-1 scroll-mt-24 items-center gap-3 py-3 text-left"
                onClick={() => selectStep(i)}>
                <span className="w-5 text-right text-xs text-slate-600">{i + 1}</span>
                <span className="shrink-0 text-brand-700"><DirectionIcon text={item.text} /></span>
                <span className="min-w-0 flex-1 break-words">
                  <span className="block font-semibold first-letter:uppercase">{item.text}</span>
                  {item.distance && item.distance !== '0 m' && <span className="text-xs text-slate-500">{item.distance}</span>}
                </span>
              </button>
              {canSpeak && <button type="button" onClick={() => readDirection(item.text)}
                aria-label={'Read direction ' + (i + 1) + ' aloud'}
                className="grid h-11 w-11 place-items-center text-brand-700"><Volume2 size={18} /></button>}
            </li>
          ))}
        </ol>
      </dialog>

      <div className="relative z-0 min-h-[180px] flex-1">
        <div className="absolute inset-0">
          <LeafletMap center={userPosition ?? activeRoute.coordinates[0]} zoom={16} userPosition={userPosition}
            accuracy={origin?.accuracy} followDevice={!!nav.live} onLocate={userPosition ? undefined : onLocate}
            userLabel={positionLabel} routeCoordinates={activeRoute.coordinates}
            routeColor={routeView.color} markers={navMarkers} className="h-full w-full" />
        </div>
      </div>

      <div data-purpose="trip-safety-bar" className="trip-summary border-t border-slate-200 bg-white">
        <div className="trip-destination flex min-w-0 items-center gap-2.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <ModeIcon size={23} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-950" title={destName}>{destName}</p>
            <p className="truncate text-xs text-slate-600">{title} · {routeView.name}
              {activeRoute.safety_score != null && <span className="trip-support"> · Support {activeRoute.safety_score}/100</span>}</p>
          </div>
        </div>
        {nav.offRoute ? (
          <p className="reroute-summary text-sm font-semibold text-slate-700" aria-busy={nav.recalculating}>
            {nav.recalculating ? 'Updating distance and arrival time…' : 'Estimates paused while off route'}
          </p>
        ) : <div className="trip-totals text-slate-900">
          <div><strong>{!nav.arrived && eta === 0 ? '<1' : eta} min</strong><span>{nav.live ? 'Time left' : 'Est. time'}</span></div>
          <div><strong>{distance}</strong><span>{nav.live ? 'Remaining' : 'Distance'}</span></div>
          <div><strong>{nav.arrived ? 'Arrived' : arrivalLabel}</strong><span>{nav.arrived ? 'Destination' : arrivalDate || (nav.live ? 'ETA' : 'ETA at start')}</span></div>
        </div>}
        <button type="button" aria-label="End Navigation"
          onClick={() => { if (window.confirm('End navigation and return home?')) onNavigate('home'); }}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700">
          <Square size={13} fill="currentColor" aria-hidden="true" />
          <span>End<span className="hidden xl:inline"> Navigation</span></span>
        </button>
      </div>
    </div>
  );
};
