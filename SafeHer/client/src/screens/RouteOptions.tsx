import React, { useState } from 'react';
import { RouteOption, ScreenType } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface RouteOptionsProps {
  onNavigate: (screen: ScreenType) => void;
  routes: RouteOption[];
  onSelectRouteForNavigation: (route: RouteOption) => void;
  userPosition: [number, number];
  destination?: { name: string; coords: [number, number] };
}

export const RouteOptions: React.FC<RouteOptionsProps> = ({
  onNavigate,
  routes,
  onSelectRouteForNavigation,
  userPosition,
  destination
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>(routes[0]?.id || 'route-support-facility');
  const [showMapPreview, setShowMapPreview] = useState(false);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) || routes[0];

  const destCoords = destination?.coords || [13.0850, 80.2240];
  const destName = destination?.name || 'Central Street, Anna Nagar';

  const handleStartNav = (route: RouteOption) => {
    onSelectRouteForNavigation(route);
    onNavigate('navigation');
  };

  const handleViewOnMap = (route: RouteOption) => {
    setSelectedRouteId(route.id);
    setShowMapPreview(true);
  };

  // Markers for the selected route preview
  const previewMarkers: MapMarkerItem[] = [
    {
      id: 'dest',
      lat: destCoords[0],
      lng: destCoords[1],
      type: 'destination',
      title: `Destination: ${destName}`
    },
    {
      id: 'p1',
      lat: 13.0872,
      lng: 80.2135,
      type: 'police',
      title: 'Anna Nagar Police Station (On Route)',
      phone: '+91 44 2621 3450'
    },
    {
      id: 'h1',
      lat: 13.0760,
      lng: 80.2220,
      type: 'hospital',
      title: 'Apollo Hospital & Emergency (Near Route)'
    },
    {
      id: 'm1',
      lat: 13.0880,
      lng: 80.2110,
      type: 'metro',
      title: 'Anna Nagar Tower Metro'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex-grow w-full pb-24">
      {/* Page Header Area */}
      <section className="mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4" data-purpose="page-title-section">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Route Options</h1>
          <p className="text-sm text-slate-500 mt-1">Compare routes and choose the one that suits you best.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition"
          >
            ← Modify Search
          </button>
          <button
            type="button"
            onClick={() => setShowMapPreview(!showMapPreview)}
            className="px-4 py-2 text-xs font-semibold text-brand-700 bg-brand-50 border border-brand-200 rounded-xl hover:bg-brand-100 transition"
          >
            {showMapPreview ? 'Hide Route Map' : '🗺 Toggle Route Map'}
          </button>
        </div>
      </section>

      {/* Interactive Map Preview (Google Maps Platform) */}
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
            Previewing: <span className="text-brand-700">{selectedRoute.name}</span> ({selectedRoute.distance_km} km)
          </div>
        </div>
      )}

      {/* BEGIN: RouteCardsGrid matching Stitch UI Screen 3 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6" data-purpose="route-cards-comparison">
        {routes.map((route) => {
          const isSelected = selectedRouteId === route.id;
          const isRecommended = route.is_recommended;

          return (
            <article
              key={route.id}
              className={`bg-white rounded-2xl p-6 flex flex-col justify-between shadow-xs transition hover:shadow-md ${
                isRecommended
                  ? 'border-2 border-emerald-500/80 ring-2 ring-emerald-500/10'
                  : 'border border-slate-200'
              } ${isSelected ? 'shadow-md' : ''}`}
            >
              <div>
                {/* Title & Badge */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center space-x-2.5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                        route.type === 'recommended'
                          ? 'bg-emerald-100 text-emerald-600'
                          : route.type === 'shortest'
                          ? 'bg-sky-100 text-sky-600'
                          : 'bg-amber-100 text-amber-500'
                      }`}
                    >
                      {route.type === 'recommended' ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                        </svg>
                      ) : route.type === 'shortest' ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24">
                          <path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M4.93 19.07L19.07 4.93"></path>
                        </svg>
                      ) : (
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                          <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                        </svg>
                      )}
                    </div>
                    <h2 className="font-bold text-slate-900 leading-snug text-base">{route.name}</h2>
                  </div>
                  {route.tag && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-800 text-white tracking-wide shrink-0">
                      {route.tag}
                    </span>
                  )}
                </div>

                {/* Tagline */}
                <p className="text-xs text-slate-500 mb-6 pl-10.5">{route.tagline}</p>

                {/* Metrics Row */}
                <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 mb-6">
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10"></circle>
                      <polyline points="12 6 12 12 14 14"></polyline>
                    </svg>
                    <div>
                      <span className="text-sm font-bold text-slate-800">{route.distance_km} km</span>
                      <span className="text-[11px] text-slate-400 block -mt-0.5">Distance</span>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <circle cx="12" cy="13" r="8"></circle>
                      <path d="M12 9v4l2 2"></path>
                      <path d="M5 3L2 6"></path>
                      <path d="M22 6l-3-3"></path>
                    </svg>
                    <div>
                      <span className="text-sm font-bold text-slate-800">{route.duration_min} mins</span>
                      <span className="text-[11px] text-slate-400 block -mt-0.5">Est. Time</span>
                    </div>
                  </div>
                </div>

                {/* Nearby Facilities Row */}
                <div className="mb-6">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {/* Police Stations */}
                    <div className="flex flex-col items-center">
                      <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-1">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 6h2v2h-2V7zm0 4h2v6h-2v-6z"></path>
                        </svg>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">Police</span>
                      <span className="text-[9px] text-slate-400">Stations</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          route.facilities_count.police > 0 ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      ></span>
                    </div>

                    {/* Hospitals */}
                    <div className="flex flex-col items-center">
                      <div className="w-7 h-7 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-1">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M19 10.5h-5.5V5h-3v5.5H5v3h5.5V19h3v-5.5H19v-3z"></path>
                        </svg>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">Hospitals</span>
                      <span className="text-[9px] text-slate-400 invisible">.</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          route.facilities_count.hospitals > 0 ? 'bg-rose-500' : 'bg-slate-300'
                        }`}
                      ></span>
                    </div>

                    {/* Pharmacies */}
                    <div className="flex flex-col items-center">
                      <div className="w-7 h-7 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mb-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="9"></circle>
                          <path d="M12 8v8m-4-4h8"></path>
                        </svg>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">Pharmacies</span>
                      <span className="text-[9px] text-slate-400 invisible">.</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          route.facilities_count.pharmacies > 0 ? 'bg-teal-500' : 'bg-slate-300'
                        }`}
                      ></span>
                    </div>

                    {/* Metro Stations */}
                    <div className="flex flex-col items-center">
                      <div className="w-7 h-7 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center mb-1">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <rect height="13" rx="2" width="16" x="4" y="3"></rect>
                          <path d="M16 19l2 2m-12 0l2-2m-2-7h12"></path>
                        </svg>
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">Metro</span>
                      <span className="text-[9px] text-slate-400">Stations</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          route.facilities_count.metro > 0 ? 'bg-purple-500' : 'bg-slate-300'
                        }`}
                      ></span>
                    </div>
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

      {/* Bottom Notice Bar */}
      <footer className="mt-10 bg-white border border-slate-200 rounded-xl py-3.5 px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center space-x-2">
            <svg className="w-4 h-4 text-emerald-700 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M12 16v-4m0-4h.01"></path>
            </svg>
            <span>Facility information is based on available verified map data and community reports.</span>
          </div>
          <div>
            <button
              onClick={() => onNavigate('facilities')}
              className="font-medium text-slate-800 hover:text-emerald-700 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-600 transition-colors"
            >
              Explore Nearby Facilities
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
