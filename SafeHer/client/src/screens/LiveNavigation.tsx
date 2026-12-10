import React, { useState, useEffect } from 'react';
import { RouteOption, ScreenType } from '../types';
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
  const [audioGuidance, setAudioGuidance] = useState(true);
  const [distanceRemaining, setDistanceRemaining] = useState('2.8 km');
  const [timeRemaining, setTimeRemaining] = useState('12 min');
  const [maneuverDistance, setManeuverDistance] = useState('200 m');

  const destCoords = destination?.coords || activeRoute.coordinates[activeRoute.coordinates.length - 1] || [13.0850, 80.2240];
  const destName = destination?.name || 'Central Street, Anna Nagar';

  // Markers along the navigation route
  const navMarkers: MapMarkerItem[] = [
    {
      id: 'dest-pin',
      lat: destCoords[0],
      lng: destCoords[1],
      type: 'destination',
      title: `Destination: ${destName}`
    },
    {
      id: 'safe-police',
      lat: 13.0872,
      lng: 80.2135,
      type: 'police',
      title: 'Anna Nagar Police Station (Safe Zone)',
      phone: '+91 44 2621 3450'
    },
    {
      id: 'nearby-hospital',
      lat: 13.0760,
      lng: 80.2220,
      type: 'hospital',
      title: 'Apollo Emergency Center'
    },
    {
      id: 'nearby-metro',
      lat: 13.0880,
      lng: 80.2110,
      type: 'metro',
      title: 'Anna Nagar Tower Metro'
    },
    {
      id: 'hazard-caution',
      lat: 13.0850,
      lng: 80.2100,
      type: 'hazard',
      title: 'Caution: Poor Lighting Area'
    }
  ];

  // Adjust maneuver metrics if simulation is on
  useEffect(() => {
    if (isSimulating) {
      const interval = setInterval(() => {
        setManeuverDistance((prev) => {
          const val = parseInt(prev) - 20;
          return val > 30 ? `${val} m` : 'Turn left now onto 2nd Avenue';
        });
      }, 2500);
      return () => clearInterval(interval);
    }
  }, [isSimulating]);

  const handleEndNavigation = () => {
    if (window.confirm('Are you sure you want to exit live safe navigation?')) {
      onNavigate('home');
    }
  };

  return (
    <div className="relative w-full h-[calc(100vh-5rem)] overflow-hidden bg-[#eaf1ec] pb-14">
      {/* Interactive Google Map */}
      <div className="absolute inset-0 z-0">
        <LeafletMap
          center={userPosition}
          zoom={16}
          userPosition={userPosition}
          routeCoordinates={activeRoute.coordinates}
          markers={navMarkers}
          showUserPulse={true}
          className="w-full h-full"
        />
      </div>

      {/* BEGIN: TurnByTurnInstructionCard matching Stitch UI Screen 4 */}
      <aside
        aria-label="Turn-by-turn direction instructions"
        className="absolute top-4 sm:top-6 left-4 sm:left-6 z-20 pointer-events-auto"
      >
        <div className="bg-[#0b3d26] text-white rounded-2xl shadow-xl p-4 sm:p-5 flex items-center space-x-4 min-w-[280px] sm:min-w-[320px] border border-emerald-800/40 backdrop-blur-xs">
          {/* Turn Left Arrow Icon */}
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-emerald-900/60 flex items-center justify-center shrink-0 border border-emerald-600/30">
            <svg
              className="w-8 h-8 sm:w-9 sm:h-9 text-white stroke-current"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
            >
              <path d="M9 14L4 9l5-5"></path>
              <path d="M4 9h11a5 5 0 0 1 5 5v6"></path>
            </svg>
          </div>

          {/* Maneuver Details */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-emerald-300 font-semibold mb-0.5">
              <span>Towards:</span>
              <span className="font-bold text-white truncate max-w-[180px]">{destName}</span>
            </div>
            <p className="text-lg sm:text-2xl font-bold leading-tight">Turn left in</p>
            <p className="text-xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5">
              {maneuverDistance}
            </p>
          </div>

          {/* Audio Guidance Speaker Button */}
          <button
            type="button"
            onClick={() => setAudioGuidance(!audioGuidance)}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors self-start shrink-0 border border-emerald-700/50 ${
              audioGuidance
                ? 'bg-emerald-900/70 text-white'
                : 'bg-emerald-950 text-slate-400'
            }`}
            title={audioGuidance ? 'Audio Guidance Enabled' : 'Mute Guidance'}
          >
            {audioGuidance ? (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"></path>
              </svg>
            ) : (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"></path>
              </svg>
            )}
          </button>
        </div>
      </aside>

      {/* Simulation Banner if GPS walking is on */}
      {isSimulating && (
        <div className="absolute top-4 right-4 z-20 bg-blue-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 animate-pulse">
          <span className="w-2 h-2 rounded-full bg-white"></span>
          Simulating Live Walk (broadcasting to recipients)
        </div>
      )}

      {/* BEGIN: BottomSafetyNavigationBar matching Stitch UI Screen 4 */}
      <div
        className="absolute bottom-16 sm:bottom-18 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-4xl"
        data-purpose="trip-safety-bar"
      >
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Left: Safest Route Label & Score Badge */}
          <div className="flex items-center space-x-3 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-brand-700 flex items-center justify-center">
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"></path>
                </svg>
              </div>
              <span className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                {activeRoute.name}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200 truncate max-w-[150px]">
                🏁 {destName}
              </span>
            </div>
            {/* Safety Score Pill Badge */}
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-xs sm:text-sm px-3 py-1 rounded-full flex items-center">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
              <span>
                Score: <strong className="font-bold text-emerald-900">{activeRoute.safety_score}/100</strong>
              </span>
            </div>
          </div>

          {/* Center: Distance, ETA, and Map Coverage */}
          <div className="flex items-center justify-center space-x-6 text-center w-full md:w-auto py-1 border-t md:border-t-0 md:border-x border-slate-100 md:px-6">
            <div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {distanceRemaining} <span className="text-slate-400 font-normal mx-1">•</span> {timeRemaining}
              </div>
              <div className="text-xs font-medium text-slate-500 mt-0.5">
                Map Coverage: <span className="font-semibold text-slate-700">{activeRoute.cctv_coverage || '78%'}</span>
              </div>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="w-full md:w-auto flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('share')}
              className="px-4 py-3 rounded-xl sm:rounded-2xl border border-brand-600 bg-brand-50 text-brand-800 hover:bg-brand-100 font-semibold text-xs sm:text-sm transition flex items-center gap-1.5"
              title="Share live tracking link"
            >
              <span>🔗 Share Live Link</span>
            </button>

            <button
              type="button"
              onClick={handleEndNavigation}
              className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-semibold text-xs sm:text-sm px-5 py-3 rounded-xl sm:rounded-2xl shadow-md hover:shadow-lg transition-all text-center flex items-center justify-center space-x-2"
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
