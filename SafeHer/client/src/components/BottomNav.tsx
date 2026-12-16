import React from 'react';
import { House, MapPin, Route, Siren, UserRound } from 'lucide-react';
import { ScreenType } from '../types';

interface BottomNavProps {
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
}

const tabs = [
  { screen: 'home', label: 'Home', icon: House },
  { screen: 'routes', label: 'Routes', icon: Route },
  { screen: 'sos', label: 'SOS', icon: Siren },
  { screen: 'facilities', label: 'Nearby', icon: MapPin },
  { screen: 'profile', label: 'Profile', icon: UserRound }
] as const;

export const BottomNav: React.FC<BottomNavProps> = ({ currentScreen, onNavigate }) => (
  <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(0,0,0,0.05)]">
    <div className="max-w-lg mx-auto flex items-stretch">
      {tabs.map(({ screen, label, icon: Icon }) => {
        const active = screen === currentScreen || (screen === 'routes' && currentScreen === 'navigation');
        const emergency = screen === 'sos';
        return (
          <button key={screen} type="button" onClick={() => onNavigate(screen)}
            aria-current={active ? 'page' : undefined}
            className={`flex-1 py-2 flex flex-col items-center gap-1 text-[11px] hover:bg-slate-50
              ${emergency ? 'text-red-700' : active ? 'text-brand-700' : 'text-slate-600'}
              ${active ? 'font-bold' : 'font-medium'}`}>
            <Icon size={21} strokeWidth={active ? 2.6 : 1.8} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  </nav>
);

export default BottomNav;
