import React, { useState } from 'react';
import { ScreenType, LiveSession, TrustedContact } from '../types';
import { api } from '../services/api';

interface ShareLiveLocationProps {
  onNavigate: (screen: ScreenType) => void;
  session: LiveSession | null;
  onStopSharing: () => void;
  contacts: TrustedContact[];
  userPosition: [number, number];
  currentAddress: string;
}

// Strip everything except digits. Indian mobiles entered as 10 digits get the
// country code (91) prepended so the wa.me deep link resolves to the right chat.
const sanitizePhone = (raw: string): string => {
  let digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) digits = '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) digits = '91' + digits.slice(1);
  return digits;
};

export const ShareLiveLocation: React.FC<ShareLiveLocationProps> = ({
  onNavigate,
  session,
  onStopSharing,
  contacts,
  userPosition,
  currentAddress
}) => {
  const [copied, setCopied] = useState(false);

  const [lat, lng] = userPosition;
  // Official Google Maps universal URL — opens the Maps app on mobile, maps.google.com on desktop.
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const destName = session?.destination_name || '';
  const where = currentAddress ? ` I'm near ${currentAddress}.` : '';
  const heading = destName ? ` I'm heading to ${destName}.` : '';
  const shareMessage =
    `Hi, I'm travelling with SafeHer Route and sharing my live location with you.${heading}${where}\n\n` +
    `Open my location in Google Maps:\n${mapsUrl}\n\n` +
    `Please keep an eye on me until I reach safely. 💚`;

  const activeContacts = contacts.filter((c) => c.is_active);

  const openWhatsApp = (phone?: string) => {
    const text = encodeURIComponent(shareMessage);
    const url = phone
      ? `https://wa.me/${sanitizePhone(phone)}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(mapsUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStop = async () => {
    if (window.confirm('Are you sure you want to stop sharing your live location?')) {
      await api.stopLiveSession(session?.id || '7f3a9d24');
      onStopSharing();
      onNavigate('home');
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 py-8 sm:py-12 pb-24">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Card Header */}
        <div className="px-6 sm:px-8 pt-7 pb-4 border-b border-slate-100 flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Share Live Location</h1>
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Info pill */}
          <div className="flex items-start p-3.5 sm:p-4 rounded-xl bg-emerald-50 border border-emerald-100 gap-3.5">
            <div className="mt-0.5 w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-emerald-950 leading-tight">Share via WhatsApp</p>
              <p className="text-xs text-emerald-800/80 mt-0.5">
                Pick a trusted contact below. WhatsApp opens with the message ready — just tap <strong>Send</strong>.
                When they tap the link, <strong>Google Maps opens on their phone</strong> at your location.
              </p>
            </div>
          </div>

          {/* Trusted contacts → one WhatsApp button each */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Send to a trusted contact
            </label>

            {activeContacts.length === 0 ? (
              <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-4">
                No trusted contacts yet.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('sos')}
                  className="text-emerald-700 font-semibold hover:underline"
                >
                  Add a contact
                </button>{' '}
                to share with them.
              </div>
            ) : (
              activeContacts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm shrink-0">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                      <p className="text-xs text-slate-500 truncate">{c.relationship} · {c.phone}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openWhatsApp(c.phone)}
                    className="shrink-0 py-2 px-3.5 bg-[#25D366] hover:bg-[#1ebe5a] text-white font-semibold text-xs rounded-lg transition flex items-center gap-1.5 shadow-xs"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.945C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 001.519 5.263l-.999 3.648 3.47-.903zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.71.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                    </svg>
                    WhatsApp
                  </button>
                </div>
              ))
            )}

            {/* Pick-in-WhatsApp fallback (opens WhatsApp's own contact picker) */}
            <button
              type="button"
              onClick={() => openWhatsApp()}
              className="w-full mt-1 py-2.5 px-4 bg-white border border-slate-200 hover:border-[#25D366] hover:text-[#1ebe5a] text-slate-700 font-semibold text-sm rounded-xl transition flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.945C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 001.519 5.263l-.999 3.648 3.47-.903z" />
              </svg>
              Choose a contact in WhatsApp
            </button>
          </div>

          {/* Copyable Google Maps link */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider" htmlFor="mapsLink">
              Google Maps Location Link
            </label>
            <div className="relative flex items-center">
              <input
                id="mapsLink"
                readOnly
                className="w-full bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl py-3 pl-4 pr-24 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none select-all font-mono"
                type="text"
                value={mapsUrl}
              />
              <button
                type="button"
                onClick={handleCopy}
                className="absolute right-2 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:text-emerald-700 hover:border-emerald-500 rounded-lg transition shadow-xs flex items-center gap-1"
                title="Copy link"
              >
                {copied ? (
                  <span className="text-emerald-600 font-bold">✓ Copied!</span>
                ) : (
                  <span>Copy</span>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-400">Opens the Google Maps app on your contact's phone at your current location.</p>
          </div>

          {/* Status details */}
          <div className="space-y-4 pt-1">
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Link expiry</p>
                <p className="text-xs text-slate-500">Share again anytime to send your updated location</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Current location</p>
                <p className="text-xs text-slate-500">{currentAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`}</p>
              </div>
            </div>
          </div>

          {/* Stop sharing */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleStop}
              className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-semibold text-sm rounded-xl transition duration-150 shadow-xs shadow-red-200"
            >
              Stop Sharing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
