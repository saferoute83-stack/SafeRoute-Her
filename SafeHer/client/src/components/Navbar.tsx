import React, { useState } from 'react';
import { ScreenType, UserProfile, UserRole, AppNotification } from '../types';

interface NavbarProps {
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
  profile?: UserProfile | null;
  role?: UserRole;
  isSosActive?: boolean;
  onOpenSos: () => void;
  userPosition?: [number, number];
  currentAddress?: string;
  onDetectGps?: () => void;
  notifications?: AppNotification[];
  unreadCount?: number;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
}

const SEVERITY_STYLE: Record<string, string> = {
  info: 'bg-blue-100 text-blue-700',
  warning: 'bg-amber-100 text-amber-800',
  critical: 'bg-rose-100 text-rose-800'
};

export const Navbar: React.FC<NavbarProps> = ({
  currentScreen,
  onNavigate,
  profile,
  role = 'user',
  isSosActive = false,
  onOpenSos,
  userPosition,
  currentAddress,
  onDetectGps,
  notifications = [],
  unreadCount = 0,
  onMarkNotificationRead,
  onMarkAllNotificationsRead
}) => {
  const isAdmin = role === 'admin' || role === 'super_admin';
  const [notifOpen, setNotifOpen] = useState(false);
  return (
    <header className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-50 shadow-xs">
      {/* SOS Alert Bar if active */}
      {isSosActive && (
        <div className="bg-red-600 text-white px-4 py-2 text-center text-xs sm:text-sm font-bold flex items-center justify-center gap-2 animate-pulse">
          <span>🚨 SOS EMERGENCY DISPATCH ACTIVE: Help requested!</span>
          <button
            onClick={onOpenSos}
            className="underline ml-2 bg-red-800 px-2 py-0.5 rounded text-xs hover:bg-red-900"
          >
            View Status
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
        {/* Brand Logo & Name */}
        <div
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-3 cursor-pointer group select-none"
          data-purpose="site-logo"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-700 flex items-center justify-center shadow-md shadow-brand-700/20 text-white transition-transform group-hover:scale-105">
            <svg
              className="w-5 h-5 sm:w-6 sm:h-6"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M10 12c1.5-2 2.5-2 4-4" strokeWidth="2" />
              <path d="M10 17c1.5-2 2.5-3 4-6" strokeWidth="2" />
            </svg>
          </div>
          <span className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            SafeHer <span className="text-brand-600">Route</span>
          </span>
        </div>

        {/* Center Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm sm:text-[15px] font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`transition-colors py-1 ${
              currentScreen === 'home'
                ? 'text-brand-700 font-semibold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-brand-600'
                : 'hover:text-brand-700'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('routes')}
            className={`transition-colors py-1 ${
              currentScreen === 'routes' || currentScreen === 'navigation'
                ? 'text-brand-700 font-semibold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-brand-600'
                : 'hover:text-brand-700'
            }`}
          >
            Routes
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sos')}
            className={`transition-colors py-1 flex items-center gap-1.5 ${
              currentScreen === 'sos'
                ? 'text-red-600 font-bold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-red-600'
                : 'hover:text-red-600 font-semibold text-slate-700'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
            SOS
          </button>
          <button
            type="button"
            onClick={() => onNavigate('facilities')}
            className={`transition-colors py-1 ${
              currentScreen === 'facilities'
                ? 'text-brand-700 font-semibold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-brand-600'
                : 'hover:text-brand-700'
            }`}
          >
            Facilities
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`transition-colors py-1 ${
              currentScreen === 'profile'
                ? 'text-brand-700 font-semibold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-brand-600'
                : 'hover:text-brand-700'
            }`}
          >
            Profile
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`transition-colors py-1 flex items-center gap-1 ${
                currentScreen === 'admin'
                  ? 'text-indigo-700 font-bold relative after:content-[""] after:absolute after:-bottom-1 after:left-0 after:right-0 after:h-0.5 after:bg-indigo-600'
                  : 'hover:text-indigo-700 font-medium'
              }`}
            >
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">
                {role === 'super_admin' ? 'Super Admin' : 'Admin'}
              </span>
            </button>
          )}
        </nav>

        {/* Right Section: User Profile & Emergency Shortcut */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Live GPS Status & Locate Button */}
          {userPosition && (
            <button
              type="button"
              onClick={onDetectGps}
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer shadow-2xs"
              title="Click to refresh live GPS fix"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping"></span>
              <span className="truncate max-w-[140px] font-bold">{currentAddress || `${userPosition[0].toFixed(3)}°, ${userPosition[1].toFixed(3)}°`}</span>
            </button>
          )}

          {/* Notifications bell (published announcements) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const opening = !notifOpen;
                setNotifOpen(opening);
                if (opening && unreadCount > 0) onMarkAllNotificationsRead?.();
              }}
              className="relative flex items-center justify-center w-9 h-9 rounded-full bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
              title="Notifications"
              aria-label="Notifications"
            >
              <svg className="w-4.5 h-4.5" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M13.73 21a2 2 0 01-3.46 0" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">Notifications</span>
                    {notifications.length > 0 && (
                      <button
                        onClick={() => onMarkAllNotificationsRead?.()}
                        className="text-[11px] text-emerald-700 font-semibold hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-slate-400">
                        No notifications yet. Safety announcements from the SafeHer team will appear here.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => onMarkNotificationRead?.(n.id)}
                          className={`px-4 py-3 cursor-pointer transition ${n.read ? 'bg-white' : 'bg-emerald-50/50'}`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${SEVERITY_STYLE[n.severity] || SEVERITY_STYLE.info}`}>
                              {n.severity}
                            </span>
                            {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>}
                            <span className="text-[10px] text-slate-400 ml-auto">
                              {new Date(n.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900 leading-snug">{n.title}</div>
                          <div className="text-xs text-slate-600 mt-0.5 whitespace-pre-line">{n.body}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Account / Sign-in Button */}
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              currentScreen === 'auth'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
            title="Account / Sign in"
          >
            <span>👤</span>
            <span className="hidden sm:inline">Account</span>
          </button>

          {/* Quick SOS Trigger Button in Header */}
          <button
            type="button"
            onClick={onOpenSos}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 transition shadow-xs"
            title="Emergency SOS"
          >
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
            SOS
          </button>

          {/* User Profile Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="relative flex items-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 rounded-full"
            aria-label="User Profile"
          >
            <img
              alt="User profile avatar"
              className="w-9 h-9 rounded-full object-cover ring-2 ring-brand-500/30 hover:ring-brand-600 transition"
              src={profile?.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80'}
            />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></span>
          </button>
        </div>
      </div>
    </header>
  );
};
