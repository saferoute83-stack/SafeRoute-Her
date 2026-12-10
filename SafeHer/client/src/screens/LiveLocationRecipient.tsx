import React, { useState } from 'react';
import { LiveSession, ScreenType } from '../types';
import { LeafletMap, MapMarkerItem } from '../components/LeafletMap';

interface LiveLocationRecipientProps {
  session: LiveSession | null;
  onNavigate: (screen: ScreenType) => void;
  userPosition: [number, number];
  batteryLevel: number;
  variant?: 1 | 2;
}

export const LiveLocationRecipient: React.FC<LiveLocationRecipientProps> = ({
  session,
  onNavigate,
  userPosition,
  batteryLevel,
  variant = 1
}) => {
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(variant === 1);
  const [activeVariant, setActiveVariant] = useState<1 | 2>(variant);

  const routeCoordinates: [number, number][] = session?.waypoints || [
    [13.0820, 80.2100],
    [13.0835, 80.2125],
    [13.0848, 80.2140],
    [13.0872, 80.2135],
    [13.0880, 80.2110],
    [13.0895, 80.2160],
    [13.0885, 80.2210],
    [13.0850, 80.2240]
  ];

  const recipientMarkers: MapMarkerItem[] = [
    {
      id: 'dest-pin',
      lat: session?.destination_lat || 13.0850,
      lng: session?.destination_lng || 80.2240,
      type: 'destination',
      title: session?.destination_name || 'Central Street, Anna Nagar (Destination)'
    }
  ];

  return (
    <div className="relative w-full h-[calc(100vh-5rem)] overflow-hidden bg-[#e8ece9] pb-14">
      {/* Interactive Google Map */}
      <div className="absolute inset-0 z-0">
        <LeafletMap
          center={userPosition}
          zoom={15}
          userPosition={userPosition}
          routeCoordinates={routeCoordinates}
          markers={recipientMarkers}
          showUserPulse={true}
          className="w-full h-full"
        />
      </div>

      {/* Top Left Title Overlay matching Screen 12 & 13 */}
      <div className="absolute top-4 sm:top-5 left-4 sm:left-6 z-20 pointer-events-auto flex items-center gap-2">
        <div className="bg-white/95 backdrop-blur-md px-4 py-2 rounded-xl shadow-md border border-slate-200/80 inline-flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <h1 className="text-sm font-semibold text-slate-800 tracking-tight">Live Location</h1>
        </div>

        {/* Switch between Recipient 1 and Recipient 2 variants */}
        <div className="hidden sm:inline-flex bg-white/90 backdrop-blur-xs p-1 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => {
              setActiveVariant(1);
              setIsDetailsExpanded(true);
            }}
            className={`px-2.5 py-1 rounded-lg transition ${
              activeVariant === 1 ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Recipient View 1
          </button>
          <button
            onClick={() => {
              setActiveVariant(2);
              setIsDetailsExpanded(false);
            }}
            className={`px-2.5 py-1 rounded-lg transition ${
              activeVariant === 2 ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Recipient View 2
          </button>
        </div>
      </div>

      {/* BEGIN: RecipientLiveCard matching Stitch UI Screens 6 & 7 */}
      <div
        className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:left-6 w-[94%] sm:w-[420px] z-30"
        data-purpose="recipient-tracking-card"
      >
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200/90 overflow-hidden backdrop-blur-md">
          {/* Header */}
          <div className="p-4 sm:p-5 pb-3.5 flex items-center justify-between border-b border-gray-100">
            <div className="flex items-center space-x-3.5">
              {/* User Avatar with Green Ring */}
              <div className="relative shrink-0">
                <img
                  alt="Priya's Profile"
                  className="w-12 h-12 rounded-full object-cover ring-2 ring-emerald-500"
                  src={session?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80'}
                />
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full"></span>
              </div>
              {/* Name and Live Timestamp */}
              <div>
                <h2 className="text-base font-bold text-slate-900 leading-tight">
                  {session?.user_name || 'Priya'}'s Live Location
                </h2>
                <div className="flex items-center text-xs text-slate-500 mt-1 space-x-1.5">
                  <span className="inline-flex items-center text-emerald-600 font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
                    Live
                  </span>
                  <span>•</span>
                  <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            </div>

            {/* Collapse / Expand Toggle Buttons */}
            <button
              type="button"
              onClick={() => setIsDetailsExpanded(!isDetailsExpanded)}
              className="text-slate-400 hover:text-slate-600 transition p-1.5 rounded-lg hover:bg-slate-50 flex flex-col items-center"
              title={isDetailsExpanded ? 'Collapse' : 'Expand'}
            >
              {isDetailsExpanded ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path d="M5 15l7-7 7 7" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              )}
            </button>
          </div>

          {/* Details Body */}
          {isDetailsExpanded && (
            <div className="p-4 sm:p-5 pt-3.5 space-y-3.5 bg-slate-50/60 animate-in fade-in duration-150">
              {/* Sharing Active */}
              <div className="flex items-start space-x-3 text-sm">
                <div className="text-emerald-600 mt-0.5 shrink-0">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path>
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 leading-snug">Sharing Active</p>
                  <p className="text-xs text-slate-500">1 hour 50 minutes remaining</p>
                </div>
              </div>

              {/* Battery Status */}
              <div className="flex items-center space-x-3 text-sm">
                <div className="text-slate-500 shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <rect height="12" rx="2" strokeLinecap="round" strokeLinejoin="round" width="17" x="2" y="6"></rect>
                    <path d="M21 10v4" strokeLinecap="round"></path>
                    <rect fill="#22c55e" height="7" rx="1" stroke="none" width="9.5" x="4.5" y="8.5"></rect>
                  </svg>
                </div>
                <p className="text-sm font-medium text-slate-800">
                  Battery <span className="font-bold">{batteryLevel}%</span>
                </p>
              </div>

              {/* Current Location Address */}
              <div className="flex items-start space-x-3 text-sm">
                <div className="text-emerald-600 mt-0.5 shrink-0">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd"></path>
                  </svg>
                </div>
                <p className="text-sm text-slate-700 leading-snug">
                  Near Central Street, Anna Nagar, Chennai
                </p>
              </div>

              {/* Recipient Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                <a
                  href="tel:+919876543210"
                  className="py-2 px-3 bg-white border border-slate-200 hover:border-emerald-500 hover:text-emerald-700 rounded-xl text-xs font-bold text-center text-slate-700 transition"
                >
                  📞 Call Priya
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold text-center transition"
                >
                  Return to App
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
