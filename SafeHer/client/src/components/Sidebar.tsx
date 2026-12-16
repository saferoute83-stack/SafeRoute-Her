import React from 'react';
import { House, MapPin, Navigation, Settings, ShieldAlert, ShieldCheck, UserRound, Users } from 'lucide-react';
import { ScreenType, UserRole } from '../types';
import { Logo } from './Logo';
import illustration from '../art/sidebar.svg';

interface SidebarProps {
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
  role?: UserRole;
  onOpenSettings: () => void;
}

const items = [
  { label: 'Home', screen: 'home', icon: House },
  { label: 'Navigate', screen: 'routes', icon: Navigation },
  { label: 'Nearby', screen: 'facilities', icon: MapPin },
  { label: 'Trusted Contacts', screen: 'contacts', icon: Users },
  { label: 'SOS', screen: 'sos', icon: ShieldAlert },
  { label: 'Profile', screen: 'profile', icon: UserRound }
] as const;

export const Sidebar: React.FC<SidebarProps> = ({ currentScreen, onNavigate, onOpenSettings, role = 'user' }) => {
  const activeScreen = currentScreen === 'navigation' ? 'routes' : currentScreen;

  return (
    <aside className="desktop-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r border-[#deeee7] lg:flex">
      <div className="flex h-20 shrink-0 items-center border-b border-[#e2f0ea] px-6">
        <Logo size={34} onClick={() => onNavigate('home')} />
      </div>
      <nav aria-label="Main" className="grid shrink-0 px-3.5">
        {items.map(({label, screen, icon: Icon}) => (
          <button key={screen} type="button" aria-current={activeScreen === screen ? 'page' : undefined}
            onClick={() => onNavigate(screen)}>
            <Icon aria-hidden="true" size={21} fill="currentColor" className={screen === 'sos' || screen === 'facilities' ? 'inset-icon' : ''} />
            {label}
          </button>
        ))}
        <button type="button" onClick={onOpenSettings} aria-haspopup="dialog">
          <Settings aria-hidden="true" size={21} fill="currentColor" className="inset-icon" /> Settings
        </button>
        {role !== 'user' && (
          <button type="button" onClick={() => onNavigate('admin')} aria-current={currentScreen === 'admin' ? 'page' : undefined}>
            <ShieldCheck size={21} aria-hidden="true" />{role === 'super_admin' ? 'Admin (Super)' : 'Admin'}
          </button>
        )}
      </nav>
      <div className="sidebar-art">
        <img src={illustration} alt="" width="247" height="370" />
        <p>Your Safety <span>Our Priority</span></p>
      </div>
    </aside>
  );
};

export default Sidebar;
