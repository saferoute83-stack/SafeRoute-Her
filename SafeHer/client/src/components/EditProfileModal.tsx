import { FormDialog } from './FormDialog';
import React, { useState, useRef } from 'react';
import { api, SessionExpiredError } from '../services/api';
import { UserProfile } from '../types';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSessionExpired: () => void;
  profile: UserProfile;
  onSuccess: (updated: UserProfile) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  onSessionExpired,
  profile,
  onSuccess
}) => {
  const [fullName, setFullName] = useState(profile.full_name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [emergencyNotes, setEmergencyNotes] = useState(profile.emergency_notes);
  const [homeAddress, setHomeAddress] = useState(profile.home_address);
  const [workAddress, setWorkAddress] = useState(profile.work_address);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const avatarPresets = [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=300&q=80',
    'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?auto=format&fit=crop&w=300&q=80',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80'
  ];

  if (!isOpen) return null;

  const handleFileUpload = (file: File) => {
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (result) setAvatarUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        email,
        phone,
        avatar_url: avatarUrl,
        emergency_notes: emergencyNotes,
        home_address: homeAddress,
        work_address: workAddress
      });
      onSuccess(updated);
      onClose();
    } catch (err: any) {
      if (err instanceof SessionExpiredError) return onSessionExpired();
      alert(err.message || 'Failed to update profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialog titleId="EditProfileModal-title" onClose={onClose}>
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <svg className="w-5 h-5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
              </svg>
            </div>
            <h2 id="EditProfileModal-title" className="text-xl font-bold text-slate-900">Edit Profile & Details</h2>
          </div>
          <button
            aria-label="Close dialog" onClick={onClose}
            className="text-slate-600 hover:text-slate-600 text-2xl leading-none p-1 cursor-pointer"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar Picture Customizer */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Profile Photo</label>
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <img
                  src={avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80'}
                  alt="Avatar preview"
                  className="w-14 h-14 rounded-full object-cover ring-2 ring-emerald-600 shadow-sm"
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer transition shadow-xs flex items-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
                    <span>Upload Image</span>
                  </button>
                  <input
                    type="file" aria-label="Upload profile photo"
                    ref={fileInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileUpload(e.target.files[0]);
                      }
                    }}
                  />
                  <span className="text-[11px] text-slate-600">PNG, JPG, WEBP</span>
                </div>
              </div>
            </div>

            {/* Presets */}
            <div className="pt-2 border-t border-slate-200">
              <span className="text-[11px] text-slate-500 font-semibold mb-1.5 block">Or choose a preset:</span>
              <div className="flex items-center gap-2 overflow-x-auto py-1">
                {avatarPresets.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAvatarUrl(preset)}
                    className={`shrink-0 w-9 h-9 rounded-full overflow-hidden transition cursor-pointer ring-2 ${
                      avatarUrl === preset ? 'ring-emerald-600 scale-105' : 'ring-slate-200 hover:ring-slate-300'
                    }`}
                  >
                    <img src={preset} alt={`Preset ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            {/* Custom URL Input */}
            <div className="pt-1 flex items-center gap-2">
              <input
                type="url" aria-label="Profile photo URL"
                placeholder="Or paste image URL (https://...)"
                value={customUrlInput}
                onChange={(e) => setCustomUrlInput(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none bg-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (customUrlInput.trim()) {
                    setAvatarUrl(customUrlInput.trim());
                    setCustomUrlInput('');
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold cursor-pointer transition"
              >
                Apply
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="EditProfileModal-name" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Full Name
              </label>
              <input id="EditProfileModal-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label htmlFor="EditProfileModal-email" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Contact email
              </label>
              <input id="EditProfileModal-email"
                aria-label="Contact email" aria-describedby="contact-email-hint"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
              />
              <p id="contact-email-hint" className="mt-1 text-xs text-slate-600">Your sign-in email stays the same.</p>
            </div>
          </div>

          <div>
            <label htmlFor="EditProfileModal-phone" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Phone Number
            </label>
            <input id="EditProfileModal-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 font-mono"
            />
          </div>

          <div>
            <label htmlFor="EditProfileModal-notes" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Medical / Emergency Notes
            </label>
            <textarea id="EditProfileModal-notes"
              rows={2}
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
              placeholder="Allergies, blood group, emergency medication..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div>
            <label htmlFor="EditProfileModal-home" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Home Address
            </label>
            <input id="EditProfileModal-home"
              type="text"
              value={homeAddress}
              onChange={(e) => setHomeAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div>
            <label htmlFor="EditProfileModal-work" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Work / Routine Destination
            </label>
            <input id="EditProfileModal-work"
              type="text"
              value={workAddress}
              onChange={(e) => setWorkAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-brand-dark hover:bg-brand-900 transition shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? 'Updating...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </FormDialog>
  );
};
