import React, { useState, useRef } from 'react';
import { Camera, ChevronRight, Info, LockKeyhole, LogOut, Map, Phone, Settings, SquarePen, UserRound } from 'lucide-react';
import { UserProfile, ScreenType } from '../types';
import { api } from '../services/api';

interface ProfileSettingsProps {
  profile: UserProfile;
  onNavigate: (screen: ScreenType) => void;
  onOpenEditModal: () => void;
  onOpenSettings: () => void;
  onUpdateProfile: (updated: UserProfile) => void;
}

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({
  profile,
  onNavigate,
  onOpenSettings,
  onOpenEditModal,
  onUpdateProfile
}) => {
  const [activeSubModal, setActiveSubModal] = useState<'privacy' | 'about' | 'routes' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        const updated = { ...profile, avatar_url: dataUrl };
        onUpdateProfile(updated);
        try {
          await api.updateProfile({ avatar_url: dataUrl });
          localStorage.setItem('safeher_profile_avatar', dataUrl);
        } catch (err) {
          console.warn('Backend avatar update warning:', err);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to log out?')) {
      localStorage.removeItem('safeher_user_session');
      onNavigate('auth');
    }
  };

  const items = [
    { label: 'Edit Profile', icon: SquarePen, open: onOpenEditModal },
    { label: 'Trusted Contacts', icon: Phone, open: () => onNavigate('sos') },
    { label: 'My Routes', icon: Map, open: () => setActiveSubModal('routes') },
    { label: 'Settings', icon: Settings, open: onOpenSettings },
    { label: 'Privacy & Permissions', icon: LockKeyhole, open: () => setActiveSubModal('privacy') },
    { label: 'About SafeHer Route', icon: Info, open: () => setActiveSubModal('about') }
  ];

  return (
    <div className="mx-auto w-full max-w-2xl p-4 sm:p-8" data-purpose="profile-page-content">
      <h1 className="mb-5 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">My Profile</h1>
      <div className="mb-6 flex items-center gap-4" data-purpose="user-info-section">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Change Photo"
          title="Change Photo"
          className="relative grid h-20 w-20 shrink-0 place-items-center rounded-full bg-brand-50 text-3xl font-bold text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100 sm:h-24 sm:w-24"
        >
          {profile.avatar_url ? (
            <img alt="" src={profile.avatar_url} className="h-full w-full rounded-full object-cover" />
          ) : (
            profile.full_name?.charAt(0).toUpperCase() || <UserRound aria-hidden="true" />
          )}
          <span className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-brand-700 p-1.5 text-white">
            <Camera size={15} aria-hidden="true" />
          </span>
        </button>
        <input type="file" ref={fileInputRef} accept="image/*" className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleAvatarChange(e.target.files[0]);
          }}
        />
        <div className="min-w-0 space-y-1 break-words">
          <h2 className="text-lg font-bold leading-tight text-slate-900 sm:text-xl">{profile.full_name}</h2>
          <p className="text-sm text-slate-600">{profile.email}</p>
          {profile.phone && <p className="text-sm text-slate-600">{profile.phone}</p>}
        </div>
      </div>
      <div data-purpose="profile-settings-grid" className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {items.map(({ label, icon: Icon, open }) => (
          <button key={label} type="button" onClick={open}
            className="menu-item-card flex w-full items-center gap-4 p-4 text-left text-sm font-medium text-slate-900 hover:bg-brand-50 focus-visible:outline-offset-[-3px] sm:p-5 sm:text-base">
            <Icon size={20} aria-hidden="true" className="text-brand-800" />
            {label}
            <ChevronRight size={17} aria-hidden="true" className="ml-auto text-slate-500" />
          </button>
        ))}
      </div>
      <div className="mt-5" data-purpose="logout-section">
        <button type="button" onClick={handleLogout}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-sm font-semibold text-red-700 hover:bg-red-50">
          <LogOut size={18} aria-hidden="true" /> Log Out
        </button>
      </div>

      {/* Sub-modals for Profile settings */}
      {activeSubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="max-h-[90svh] overflow-auto bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg">
                {activeSubModal === 'privacy' && 'Privacy & Permissions'}
                {activeSubModal === 'about' && 'About SafeHer Route'}
                {activeSubModal === 'routes' && 'My Routes'}
              </h3>
              <button
                onClick={() => setActiveSubModal(null)}
                aria-label="Close dialog" className="h-10 w-10 text-slate-500 hover:text-slate-700 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            {activeSubModal === 'privacy' && (
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  <strong>GPS Location Sharing:</strong> Your location is only broadcast when you explicitly start a live navigation session or share a link.
                </p>
                <p>
                  <strong>Automated Expiry:</strong> All live tracking links automatically terminate after 2 hours or when you tap 'Stop Sharing'.
                </p>
                <p>
                  <strong>You stay in control:</strong> location links are shared only through apps you choose (e.g. WhatsApp), and SafeHer never sends a message on your behalf — you always press Send yourself.
                </p>
              </div>
            )}

            {activeSubModal === 'about' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">SafeHer Route v2.0</p>
                <p>Empowering women with secure mobility, live location sharing with trusted contacts, and quick access to emergency support. SafeHer is a safety aid, not a replacement for official emergency services.</p>
                <p className="pt-2 text-slate-400">Built with React, Vite, TypeScript, Tailwind CSS, OpenStreetMap (Leaflet, OSRM, Nominatim), Node.js + Express, and Supabase.</p>
              </div>
            )}

            {activeSubModal === 'routes' && (
              <div className="space-y-2 text-xs">
                <p className="text-slate-600">These are example trips. Saving routes is currently unavailable.</p>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="font-bold text-slate-800">Home to Tidel Park</div>
                  <div className="text-slate-500">via <span className="md:hidden">Most Nearby Support</span><span className="hidden md:inline">Support-Facility Route</span> • 18 mins</div>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="font-bold text-slate-800">Home to Central Street Hub</div>
                  <div className="text-slate-500">via Safe Boulevard • 5.8 km</div>
                </div>
              </div>
            )}

            <button
              onClick={() => setActiveSubModal(null)}
              className="mt-6 w-full py-2 bg-brand-dark text-white rounded-xl text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
