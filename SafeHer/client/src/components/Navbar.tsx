import React, { useState } from 'react';
import { ScreenType, UserProfile, UserRole, AppNotification } from '../types';
import { Logo } from './Logo';
import { UserRound } from 'lucide-react';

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
    <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-50 shadow-xs">
      {/* Emergency-mode bar if active. Honest: SafeHer does not contact anyone on
          its own — this only means the user opened emergency mode. */}
      {isSosActive && (
        <div className="bg-red-600 text-white px-4 py-2 text-center text-xs sm:text-sm font-bold flex items-center justify-center gap-2 animate-pulse">
          <span>🚨 Emergency mode is on — call 112 or share your live location.</span>
          <button
            onClick={onOpenSos}
            className="underline ml-2 bg-red-800 px-2 py-0.5 rounded text-xs hover:bg-red-900"
          >
            Open actions
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 lg:h-20 flex items-center justify-between">
        <Logo size={32} onClick={() => onNavigate('home')} className="lg:hidden" />
        <button type="button" onClick={() => onNavigate('home')}
          className="hidden lg:flex text-sm font-medium text-slate-600 hover:text-brand-700">
          Safer Journeys. Smarter Choices.
        </button>
        {isAdmin && (
          <button type="button" onClick={() => onNavigate('admin')}
            className="lg:hidden text-xs font-semibold text-indigo-700 px-1 py-3">
            Admin
          </button>
        )}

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
          <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setNotifOpen(false); }}>
            <button
              type="button"
              onClick={() => {
                const opening = !notifOpen;
                setNotifOpen(opening);
                if (opening && unreadCount > 0) onMarkAllNotificationsRead?.();
              }}
              aria-expanded={notifOpen}
              className="relative z-50 flex items-center justify-center w-10 h-10 rounded-full text-slate-900 hover:bg-slate-100"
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
                <div className="absolute -right-[4.5rem] top-full mt-3 w-80 max-w-[calc(100vw-1.5rem)] lg:-right-28 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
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
                  <div className="max-h-[min(60svh,24rem)] overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-slate-600">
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

          {/* Quick SOS Trigger Button in Header */}
          <button
            type="button"
            onClick={onOpenSos}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition shadow-xs"
            title="Emergency SOS"
          >
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
            SOS
          </button>

          {/* User Profile Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="hidden lg:flex relative items-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 rounded-full"
            aria-label="User Profile"
          >
            {profile?.avatar_url ? (
              <img alt="" className="w-9 h-9 rounded-full object-cover" src={profile.avatar_url} />
            ) : (
              <span className="w-9 h-9 rounded-full grid place-items-center text-brand-800 bg-brand-50">
                <UserRound size={19} aria-hidden="true" />
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
