import React from 'react';
import { ScreenType } from '../types';

interface SimulationBarProps {
  currentScreen: ScreenType;
  onSelectScreen: (screen: ScreenType) => void;
  isSimulatingGps: boolean;
  onToggleGpsSimulation: () => void;
  batteryLevel: number;
  onTriggerSosModal: () => void;
}

export const SimulationBar: React.FC<SimulationBarProps> = ({
  currentScreen,
  onSelectScreen,
  isSimulatingGps,
  onToggleGpsSimulation,
  batteryLevel,
  onTriggerSosModal
}) => {
  const screens: { id: ScreenType; label: string; num: number }[] = [
    { id: 'auth', label: 'Token Auth', num: 0 },
    { id: 'landing', label: 'Landing Page', num: 1 },
    { id: 'home', label: 'Home Map', num: 2 },
    { id: 'routes', label: 'Route Options', num: 3 },
    { id: 'navigation', label: 'Live Navigation', num: 4 },
    { id: 'share', label: 'Share Link', num: 5 },
    { id: 'recipient1', label: 'Recipient View 1', num: 6 },
    { id: 'recipient2', label: 'Recipient View 2', num: 7 },
    { id: 'alerts', label: 'Community Alerts', num: 8 },
    { id: 'facilities', label: 'Nearby Facilities', num: 9 },
    { id: 'sos', label: 'SOS & Contacts', num: 10 },
    { id: 'profile', label: 'Profile Settings', num: 11 },
    { id: 'admin', label: 'Admin Portal', num: 12 },
  ];

  return (
    <aside aria-label="Real-time Stitch screen navigation and simulation tools" className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 text-white shadow-2xl px-3 py-2 text-xs">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
        {/* Screen switcher pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 no-scrollbar">
          <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            Screens:
          </span>
          {screens.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelectScreen(s.id)}
              className={`shrink-0 px-2.5 py-1 rounded-lg font-medium transition text-[11px] flex items-center gap-1 ${
                currentScreen === s.id
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-xs'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              }`}
            >
              <span className="opacity-60 text-[9px]">#{s.num}</span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        {/* Live Simulation controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* GPS Simulation Toggle */}
          <button
            onClick={onToggleGpsSimulation}
            className={`px-3 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1.5 transition ${
              isSimulatingGps
                ? 'bg-blue-500 text-white animate-pulse'
                : 'bg-slate-800 text-blue-300 hover:bg-slate-700'
            }`}
            title="Simulates moving along the route in real-time"
          >
            <span>{isSimulatingGps ? '⏹ Stop GPS Walk' : '▶ Simulate GPS Move'}</span>
          </button>

          {/* Quick SOS Trigger */}
          <button
            onClick={onTriggerSosModal}
            className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] flex items-center gap-1"
            title="Trigger Distress Alert"
          >
            <span>🚨 SOS</span>
          </button>

          {/* Battery Status */}
          <div className="hidden lg:flex items-center gap-1 px-2 py-0.5 bg-slate-800 rounded text-slate-300 text-[10px]">
            <span>🔋 {batteryLevel}%</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
