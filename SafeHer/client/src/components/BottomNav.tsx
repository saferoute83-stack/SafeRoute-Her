import React from 'react';
import { ScreenType } from '../types';

interface BottomNavProps {
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
}

// Mobile bottom tab bar — Home · Routes · SOS · Profile (per the design boards).
// Hidden from lg and up, where the desktop Sidebar takes over. Removed-feature
// tabs (Alerts / Assistant) are intentionally absent.
export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => {
  const Item: React.FC<{
    screen: ScreenType | ScreenType[];
    label: string;
    onClick?: () => void;
    children: React.ReactNode;
  }> = ({ screen, label, onClick, children }) => {
    const screens = Array.isArray(screen) ? screen : [screen];
    const active = screens.includes(currentScreen);
    return (
      <button
        type="button"
        onClick={onClick || (() => onNavigate(screens[0]))}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
          active ? 'text-brand-700' : 'text-slate-400 hover:text-brand-600'
        }`}
      >
        {children}
        <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
      </button>
    );
  };

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_12px_rgba(0,0,0,0.05)]">
      <div className="max-w-md mx-auto flex items-stretch justify-around px-2 relative">
        <Item screen="home" label="Home">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 10.5L12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" />
          </svg>
        </Item>
        <Item screen={['routes', 'navigation']} label="Routes">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="19" r="2.2" /><circle cx="18" cy="5" r="2.2" />
            <path d="M8 19h6a4 4 0 004-4V9" /><path d="M16 5h-6a4 4 0 00-4 4v6" />
          </svg>
        </Item>

        {/* Center SOS — elevated red button → opens the SOS screen */}
        <button
          type="button"
          onClick={() => onNavigate('sos')}
          className="flex-1 flex flex-col items-center justify-start -mt-5"
          aria-label="SOS and safety"
        >
          <span className={`w-14 h-14 rounded-full text-white flex items-center justify-center shadow-lg shadow-red-600/30 border-4 border-white active:scale-95 transition ${
            currentScreen === 'sos' ? 'bg-red-700 ring-2 ring-red-200' : 'bg-red-600'
          }`}>
            <span className="text-[11px] font-black tracking-wide">SOS</span>
          </span>
          <span className={`text-[10px] mt-0.5 ${currentScreen === 'sos' ? 'font-bold text-red-700' : 'font-bold text-red-600'}`}>SOS</span>
        </button>

        <Item screen="profile" label="Profile">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="3.2" /><path d="M5.5 20a6.5 6.5 0 0113 0" />
          </svg>
        </Item>
      </div>
    </nav>
  );
};

export default BottomNav;
