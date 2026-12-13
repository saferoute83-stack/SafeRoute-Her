import React, { useState, useRef } from 'react';
import { UserProfile, ScreenType } from '../types';
import { api } from '../services/api';

interface ProfileSettingsProps {
  profile: UserProfile;
  onNavigate: (screen: ScreenType) => void;
  onOpenEditModal: () => void;
  onUpdateProfile: (updated: UserProfile) => void;
}

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({
  profile,
  onNavigate,
  onOpenEditModal,
  onUpdateProfile
}) => {
  const [activeSubModal, setActiveSubModal] = useState<'privacy' | 'appSettings' | 'about' | 'routes' | null>(null);
  const [nightMode, setNightMode] = useState(false);
  const [offlineMaps, setOfflineMaps] = useState(true);
  const [voiceGuidance, setVoiceGuidance] = useState(true);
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

  return (
    <div className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 pb-28" data-purpose="profile-page-content">
      {/* Page Header Title matching Screen 11 */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">My Profile</h1>
      </div>

      {/* Main Container Card matching Screen 11 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-8">
        {/* User Profile Bio Card Section */}
        <div className="flex items-center space-x-5 pb-6 border-b border-slate-100" data-purpose="user-info-section">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="relative group cursor-pointer"
            title="Click to change profile picture"
          >
            <img
              alt="Profile avatar"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover ring-2 ring-slate-100 shadow-xs transition group-hover:brightness-90"
              src={profile.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80'}
            />
            <div className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white ring-1 ring-slate-100"></div>
            {/* Hover Camera Overlay */}
            <div className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition-opacity">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              <span className="text-[9px] font-bold mt-0.5">Change</span>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleAvatarChange(e.target.files[0]);
                }
              }}
            />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">{profile.full_name}</h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100/80 rounded-lg border border-emerald-200 cursor-pointer transition shadow-2xs"
              >
                <span>📷 Change Photo</span>
              </button>
            </div>
            <p className="text-sm font-normal text-slate-500">{profile.email}</p>
            <p className="text-xs text-slate-400 font-mono">{profile.phone}</p>
          </div>
        </div>

        {/* Settings & Links Grid (Two Columns matching Stitch UI Screen 11) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4" data-purpose="profile-settings-grid">
          {/* Left Column Menu Items */}
          <div className="space-y-3">
            {/* Edit Profile */}
            <button
              type="button"
              onClick={onOpenEditModal}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">Edit Profile</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>

            {/* Trusted Contacts */}
            <button
              type="button"
              onClick={() => onNavigate('sos')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">Trusted Contacts</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>

            {/* My Routes */}
            <button
              type="button"
              onClick={() => setActiveSubModal('routes')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.314c-.317-.159-.69-.159-1.006 0L3.622 5.75A1.125 1.125 0 003 6.755v12.425c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">My Routes</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>

            {/* Privacy Settings */}
            <button
              type="button"
              onClick={() => setActiveSubModal('privacy')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">Privacy Information</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>
          </div>

          {/* Right Column Menu Items */}
          <div className="space-y-3">
            {/* Privacy & Security */}
            <button
              type="button"
              onClick={() => setActiveSubModal('privacy')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">Privacy & Permissions</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>

            {/* App Settings */}
            <button
              type="button"
              onClick={() => setActiveSubModal('appSettings')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" strokeLinecap="round" strokeLinejoin="round"></path>
                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">App Settings</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>

            {/* About SafeHer Route */}
            <button
              type="button"
              onClick={() => setActiveSubModal('about')}
              className="w-full text-left menu-item-card flex items-center justify-between p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 group transition"
            >
              <div className="flex items-center space-x-3.5">
                <span className="text-slate-500 group-hover:text-[#047857] transition-colors">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-800 group-hover:text-slate-900">About SafeHer Route</span>
              </div>
              <svg className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </button>
          </div>
        </div>

        {/* Bottom Action / Log Out matching Screen 11 */}
        <div className="pt-4 flex justify-end" data-purpose="logout-section">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl border border-red-200 text-red-600 hover:text-red-700 hover:bg-red-50/80 hover:border-red-300 transition-all font-medium text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 cursor-pointer shadow-xs"
          >
            <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {/* Sub-modals for Profile settings */}
      {activeSubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-lg">
                {activeSubModal === 'appSettings' && 'App Preferences'}
                {activeSubModal === 'privacy' && 'Privacy & Permissions'}
                {activeSubModal === 'about' && 'About SafeHer Route'}
                {activeSubModal === 'routes' && 'My Saved Routes'}
              </h3>
              <button
                onClick={() => setActiveSubModal(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                &times;
              </button>
            </div>

            {activeSubModal === 'appSettings' && (
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">Voice Navigation</div>
                    <div className="text-xs text-slate-500">Audio spoken maneuver instructions</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceGuidance}
                    onChange={(e) => setVoiceGuidance(e.target.checked)}
                    className="w-5 h-5 text-brand-600 rounded"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">Google Maps Platform Offline Cache</div>
                    <div className="text-xs text-slate-500">Cache local map tiles for low network</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={offlineMaps}
                    onChange={(e) => setOfflineMaps(e.target.checked)}
                    className="w-5 h-5 text-brand-600 rounded"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">Night Safe Route Optimization</div>
                    <div className="text-xs text-slate-500">Prioritize street lighting above all</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={nightMode}
                    onChange={(e) => setNightMode(e.target.checked)}
                    className="w-5 h-5 text-brand-600 rounded"
                  />
                </div>
              </div>
            )}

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
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="font-bold text-slate-800">Home to Tidel Park</div>
                  <div className="text-slate-500">via Support-Facility Route • 18 mins</div>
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
