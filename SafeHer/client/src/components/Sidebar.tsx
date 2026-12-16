import React from 'react';
import { ScreenType, UserRole } from '../types';
import { Logo } from './Logo';

interface SidebarProps {
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
  role?: UserRole;
}

// Desktop left sidebar (lg and up), per Board 4. Hidden on mobile, where the
// BottomNav takes over. Fixed to the left edge; the content column is offset by
// lg:pl-64 in App.
export const Sidebar: React.FC<SidebarProps> = ({ currentScreen, onNavigate, role = 'user' }) => {
  const isAdmin = role === 'admin' || role === 'super_admin';

  const items: { label: string; screens: ScreenType[]; go: ScreenType; icon: React.ReactNode }[] = [
    {
      label: 'Home', screens: ['home'], go: 'home',
      icon: <path d="M3 10.5L12 3l9 7.5M5 9.5V21h14V9.5" />
    },
    {
      label: 'Routes', screens: ['routes', 'navigation'], go: 'routes',
      icon: <><circle cx="6" cy="19" r="2.2" /><circle cx="18" cy="5" r="2.2" /><path d="M8 19h6a4 4 0 004-4V9M16 5h-6a4 4 0 00-4 4v6" /></>
    },
    {
      label: 'Nearby', screens: ['facilities'], go: 'facilities',
      icon: <><path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 1116 0Z" /><circle cx="12" cy="10" r="3" /></>
    },
    {
      label: 'Trusted Contacts', screens: ['contacts'], go: 'contacts',
      icon: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0112 0M16 3.5a3 3 0 010 5.8M21 20a6 6 0 00-5-5.9" /></>
    },
    {
      label: 'SOS', screens: ['sos'], go: 'sos',
      icon: <path d="M12 3l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
    },
    {
      label: 'Profile', screens: ['profile'], go: 'profile',
      icon: <><circle cx="12" cy="8" r="3.2" /><path d="M5.5 20a6.5 6.5 0 0113 0" /></>
    }
  ];

  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 w-64 bg-white border-r border-slate-200 flex-col z-40">
      <div className="h-20 flex items-center px-6 border-b border-slate-100">
        <Logo size={34} onClick={() => onNavigate('home')} />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
        {items.map((it) => {
          const active = it.screens.includes(currentScreen);
          return (
            <button
              key={it.label}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(it.go)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                active ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-700'
              }`}
            >
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
                {it.icon}
              </svg>
              {it.label}
            </button>
          );
        })}

        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
              currentScreen === 'admin' ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-50 hover:text-indigo-700'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" /><path d="M9.5 12l1.8 1.8L15 10" />
            </svg>
            {role === 'super_admin' ? 'Admin (Super)' : 'Admin'}
          </button>
        )}
      </nav>

      <div className="px-6 py-5 border-t border-slate-100">
        <p className="text-sm font-bold text-brand-800">Your Safety</p>
        <p className="text-xs text-slate-400">Our Priority</p>
      </div>
    </aside>
  );
};

export default Sidebar;
