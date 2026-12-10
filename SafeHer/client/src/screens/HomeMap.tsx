import React, { useState, useEffect } from 'react';
import { ScreenType } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface HomeMapProps {
  onNavigate: (screen: ScreenType) => void;
  userPosition: [number, number];
  onUpdateOriginDestination: (origin: string, dest: string, newOriginCoords?: [number, number]) => void;
  currentAddress?: string;
  gpsAccuracy?: number;
  onDetectGps?: () => void;
  onUserPositionChange?: (lat: number, lng: number, address?: string) => void;
}

export const HomeMap: React.FC<HomeMapProps> = ({
  onNavigate,
  userPosition,
  onUpdateOriginDestination,
  currentAddress,
  onDetectGps,
  onUserPositionChange
}) => {
  const [origin, setOrigin] = useState('Current Location (Live GPS)');
  const [destination, setDestination] = useState('Central Street, Anna Nagar, Chennai');

  // Automatically sync origin input with real-time GPS reverse-geocoded location
  useEffect(() => {
    if (currentAddress) {
      setOrigin(`Current Location (${currentAddress})`);
    } else {
      setOrigin('Current Location (Live GPS)');
    }
  }, [currentAddress]);

  // Dynamic safety markers placed around user's active live GPS position
  const locality = currentAddress ? currentAddress.split(',')[0].trim() : 'Local Area';
  const mapMarkers: MapMarkerItem[] = [
    {
      id: 'm1',
      lat: userPosition[0] + 0.0035,
      lng: userPosition[1] + 0.0025,
      type: 'police',
      title: `${locality} Police Station & Safe Haven`,
      subtitle: 'Verified Safe Zone • Open 24/7 • Active PCR Patrol',
      phone: '+91 100'
    },
    {
      id: 'm2',
      lat: userPosition[0] + 0.0020,
      lng: userPosition[1] - 0.0028,
      type: 'hazard',
      title: 'Reported Caution Area',
      subtitle: 'Low street lighting reported recently'
    },
    {
      id: 'm3',
      lat: userPosition[0] - 0.0040,
      lng: userPosition[1] + 0.0035,
      type: 'hospital',
      title: `Emergency Hospital & 24/7 Casualty`,
      subtitle: 'Emergency Medical Care & Trauma Center',
      phone: '+91 108'
    },
    {
      id: 'm4',
      lat: userPosition[0] + 0.0025,
      lng: userPosition[1] - 0.0022,
      type: 'metro',
      title: `${locality} Metro & Transit Hub`,
      subtitle: 'Well-lit transit hub with constant security'
    },
    {
      id: 'm5',
      lat: userPosition[0] - 0.0018,
      lng: userPosition[1] - 0.0015,
      type: 'pharmacy',
      title: `24/7 Pharmacy & Safe Haven`,
      subtitle: 'Well-lit commercial safety haven'
    }
  ];

  const handleSwap = () => {
    const temp = origin;
    setOrigin(destination);
    setDestination(temp);
  };

  const handleFindRoutes = () => {
    onUpdateOriginDestination(origin, destination);
    onNavigate('routes');
  };

  return (
    <div className="flex-1 relative flex flex-col justify-between max-w-7xl w-full mx-auto p-3 sm:p-6 pb-20">
      {/* Map Outer Card Container matching Stitch UI Screen 2 */}
      <div className="relative w-full h-[780px] rounded-2xl overflow-hidden border border-slate-200/90 shadow-lg bg-slate-200 flex flex-col justify-between">
        {/* Google Maps Container */}
        <div className="absolute inset-0 z-0">
          <LeafletMap
            center={userPosition}
            zoom={16}
            userPosition={userPosition}
            markers={mapMarkers}
            showUserPulse={true}
            draggableUser={true}
            onUserPositionChange={(lat, lng) => onUserPositionChange?.(lat, lng)}
            onMapClick={(lat, lng) => onUserPositionChange?.(lat, lng)}
            className="w-full h-full"
          />
        </div>

        {/* Floating Top-Left Live Location Pill */}
        <div className="absolute top-4 left-4 z-20 pointer-events-auto max-w-[80%] sm:max-w-md">
          <div className="bg-white/95 backdrop-blur-md px-3.5 py-2 rounded-xl border border-slate-200/90 shadow-md flex items-center gap-2.5 text-xs text-slate-800">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-600"></span>
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-slate-900 truncate leading-tight">
                {currentAddress || 'Live GPS Active'}
              </span>
              <span className="text-[10px] text-slate-500 font-mono truncate">
                {userPosition[0].toFixed(5)}° N, {userPosition[1].toFixed(5)}° E • Tap map to pinpoint
              </span>
            </div>
          </div>
        </div>

        {/* Floating Top-Right Live GPS Indicator */}
        <div className="absolute top-4 right-4 z-20">
          <button
            type="button"
            onClick={onDetectGps}
            className="px-3.5 py-2 bg-white/95 hover:bg-white text-emerald-950 font-bold rounded-xl shadow-lg border border-slate-200/90 text-xs flex items-center gap-2 backdrop-blur-md transition hover:scale-105 cursor-pointer"
            title="Recenter to Live GPS Location"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 animate-ping"></span>
            <span>Live GPS</span>
          </button>
        </div>

        {/* RouteSearchFloatingPanel matching Stitch UI Screen 2 */}
        <section className="relative z-20 m-4 sm:m-6 mt-auto" data-purpose="route-search-card">
          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-2xl border border-slate-200/90 max-w-4xl mx-auto backdrop-blur-xs">
            <div className="flex flex-col gap-3">
              {/* Inputs Box with Origin and Destination */}
              <div className="relative bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col justify-between">
                {/* Origin Input (Live GPS) */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = origin.replace(/^Current Location \(/, '').replace(/\)$/, '').trim();
                    if (clean && !clean.startsWith('Current Location')) {
                      onUpdateOriginDestination(clean, destination);
                    }
                  }}
                  className="relative flex items-center space-x-3 py-1.5 border-b border-slate-200/70"
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 ring-4 ring-emerald-100 shrink-0" title="Your Live GPS Position"></span>
                  <input
                    aria-label="Origin point"
                    className="w-full bg-transparent border-0 p-0 text-slate-800 text-sm sm:text-base font-semibold focus:ring-0 placeholder:text-slate-400"
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Search origin address or area..."
                  />
                  <button
                    type="button"
                    onClick={onDetectGps}
                    className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 shrink-0 flex items-center gap-1 cursor-pointer transition"
                    title="Refresh Live GPS location"
                  >
                    <span>🎯</span>
                    <span>Locate Me</span>
                  </button>
                </form>

                {/* Destination Input */}
                <div className="flex items-center space-x-3 py-1.5 pt-2.5">
                  <span className="text-rose-500 shrink-0">
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"></path>
                    </svg>
                  </span>
                  <input
                    aria-label="Destination address or place"
                    className="w-full bg-transparent border-0 p-0 text-slate-800 text-sm sm:text-base focus:ring-0 placeholder:text-slate-400"
                    placeholder="Where to? (e.g. Marina Beach, Airport, Tidel Park)"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                  />
                </div>

                {/* Swap Icon Button */}
                <button
                  type="button"
                  aria-label="Swap locations"
                  onClick={handleSwap}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition"
                  title="Swap origin and destination"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M7 16V4m0 0L3 8m4-4l4 4m6 4v12m0 0l4-4m-4 4l-4-4" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </button>
              </div>

              {/* Quick Destination Suggestions */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
                <span className="text-slate-400 font-medium shrink-0">Destination:</span>
                <button
                  type="button"
                  onClick={() => setDestination('Central Street, Anna Nagar, Chennai')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full shrink-0 transition"
                >
                  📍 Central Street, Anna Nagar
                </button>
                <button
                  type="button"
                  onClick={() => setDestination('Tidel Park, Tharamani, Chennai')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full shrink-0 transition"
                >
                  🏢 Tidel Park (Work)
                </button>
                <button
                  type="button"
                  onClick={() => setDestination('Anna Nagar Tower Metro')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full shrink-0 transition"
                >
                  🚇 Tower Metro Station
                </button>
                <button
                  type="button"
                  onClick={() => setDestination('Phoenix Marketcity, Velachery')}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full shrink-0 transition"
                >
                  🛍️ Phoenix Marketcity
                </button>
              </div>

              {/* Primary Find Routes Button */}
              <button
                type="button"
                onClick={handleFindRoutes}
                className="w-full py-3.5 bg-brand-dark hover:bg-brand-900 text-white font-semibold rounded-xl text-center shadow-md shadow-brand-900/10 hover:shadow-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-700 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Find Routes from Live Location</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M14 5l7 7m0 0l-7 7m7-7H3" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
