import { FormDialog } from '../components/FormDialog';
import React, { useState, useRef } from 'react';
import { PrivacyInfo } from '../components/PrivacyInfo';
import { Camera, ChevronRight, Info, KeyRound, LockKeyhole, LogOut, Map, Phone, Settings, SquarePen, UserRound } from 'lucide-react';
import { UserProfile, ScreenType } from '../types';
import { api, SessionExpiredError } from '../services/api';

interface ProfileSettingsProps {
  profile: UserProfile;
  onNavigate: (screen: ScreenType) => void;
  onOpenEditModal: () => void;
  onOpenSettings: () => void;
  onAccountSecurity: () => void;
  onLogout: () => void;
  onSessionExpired: () => void;
  onUpdateProfile: (updated: UserProfile) => void;
}

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({
  profile,
  onNavigate,
  onOpenSettings,
  onOpenEditModal,
  onAccountSecurity,
  onLogout,
  onSessionExpired,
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
        try {
          onUpdateProfile(await api.updateProfile({ avatar_url: dataUrl }));
        } catch (err) {
          if (err instanceof SessionExpiredError) return onSessionExpired();
          alert('Could not save your photo. Please try again.');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogout = () => {
    if (window.confirm('Are you sure you want to log out?')) {
      onLogout();
    }
  };

  const items = [
    { label: 'Edit Profile', icon: SquarePen, open: onOpenEditModal },
    { label: 'Trusted Contacts', icon: Phone, open: () => onNavigate('contacts') },
    { label: 'My Routes', icon: Map, open: () => setActiveSubModal('routes') },
    { label: 'Account security', icon: KeyRound, open: onAccountSecurity },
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
        <FormDialog titleId="ProfileSettings-title" onClose={() => setActiveSubModal(null)}>
          <div className="max-h-[90svh] overflow-auto bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h2 id="ProfileSettings-title" className="font-bold text-slate-900 text-lg">
                {activeSubModal === 'privacy' && 'Privacy & Permissions'}
                {activeSubModal === 'about' && 'About SafeHer Route'}
                {activeSubModal === 'routes' && 'My Routes'}
              </h2>
              <button
                onClick={() => setActiveSubModal(null)}
                aria-label="Close dialog" className="h-10 w-10 text-slate-500 hover:text-slate-700 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            {activeSubModal === 'privacy' && <PrivacyInfo />}

            {activeSubModal === 'about' && (
              <div className="space-y-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">SafeHer Route v2.0</p>
                <p>Empowering women with secure mobility, live location sharing with trusted contacts, and quick access to emergency support. SafeHer is a safety aid, not a replacement for official emergency services.</p>
                <p className="pt-2 text-slate-600">Built with React, Vite, TypeScript, Tailwind CSS, OpenStreetMap (Leaflet, OSRM, Nominatim), Node.js + Express, and Supabase.</p>
              </div>
            )}

            {activeSubModal === 'routes' && (
              <div className="space-y-2 text-xs">
                <p className="text-sm text-slate-600">Saving trips is currently unavailable. You can still plan a route and compare nearby support.</p>
                <button type="button" className="py-3 text-sm font-semibold text-brand-700 underline"
                  onClick={() => onNavigate('home')}>Plan a route</button>
              </div>
            )}

            <button
              onClick={() => setActiveSubModal(null)}
              className="mt-6 w-full py-2 bg-brand-dark text-white rounded-xl text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </FormDialog>
      )}
    </div>
  );
};
