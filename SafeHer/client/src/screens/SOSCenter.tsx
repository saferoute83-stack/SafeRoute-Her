import React, { useState } from 'react';
import { TrustedContact, ScreenType } from '../types';
import { api } from '../services/api';

interface SOSCenterProps {
  contacts: TrustedContact[];
  onOpenSosModal: () => void;
  onOpenAddContactModal: () => void;
  onRefreshContacts: () => void;
  onNavigate: (screen: ScreenType) => void;
}

export const SOSCenter: React.FC<SOSCenterProps> = ({
  contacts,
  onOpenSosModal,
  onOpenAddContactModal,
  onRefreshContacts,
  onNavigate
}) => {
  const [activeTab, setActiveTab] = useState<'both' | 'sos' | 'contacts'>('both');

  const handleDeleteContact = async (id: string, name: string) => {
    if (window.confirm(`Are you sure you want to remove ${name} from your trusted contacts?`)) {
      await api.deleteContact(id);
      onRefreshContacts();
    }
  };

  return (
    <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28" data-purpose="safety-hub-container">
      {/* Tab Controls / Screen View Switcher matching Stitch UI Screen 10 */}
      <div className="flex flex-wrap items-center justify-between pb-6 border-b border-gray-200 mb-8 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Emergency & Contact Center</h1>
          <p className="text-sm text-gray-500 mt-0.5">Quick access to distress dispatch and verified circle contacts.</p>
        </div>

        <div className="inline-flex p-1 bg-gray-100 rounded-xl" role="tablist">
          <button
            onClick={() => setActiveTab('both')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
              activeTab === 'both' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            All in One
          </button>
          <button
            onClick={() => setActiveTab('sos')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'sos' ? 'bg-white text-red-600 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
            Emergency SOS
          </button>
          <button
            onClick={() => setActiveTab('contacts')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
              activeTab === 'contacts' ? 'bg-white text-emerald-800 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Trusted Contacts ({contacts.length})
          </button>
        </div>
      </div>

      {/* Dual Layout View matching Stitch UI */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* BEGIN: Screen 9 - Emergency SOS Center */}
        {(activeTab === 'both' || activeTab === 'sos') && (
          <section
            className={`${
              activeTab === 'sos' ? 'lg:col-span-12 max-w-2xl mx-auto' : 'lg:col-span-6'
            } bg-white border border-gray-200/90 rounded-2xl p-6 sm:p-10 shadow-xs flex flex-col items-center text-center relative overflow-hidden`}
            data-purpose="emergency-sos-screen"
          >
            {/* Screen Badge */}
            <span className="absolute top-4 left-4 text-xs font-semibold uppercase tracking-wider text-gray-400 bg-gray-50 px-2.5 py-1 rounded-md border border-gray-200">
              Emergency SOS
            </span>

            {/* Giant Pulsing SOS Button Container */}
            <div className="my-6 relative flex items-center justify-center">
              <div className="w-56 h-56 rounded-full bg-red-100/60 flex items-center justify-center animate-sos-pulse">
                <div className="w-44 h-44 rounded-full bg-red-200/70 flex items-center justify-center">
                  <button
                    aria-label="Activate Emergency SOS"
                    onClick={onOpenSosModal}
                    className="w-32 h-32 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white flex flex-col items-center justify-center shadow-lg transition duration-200 cursor-pointer focus:outline-none focus:ring-4 focus:ring-red-400"
                  >
                    <svg className="w-7 h-7 mb-1 text-white animate-bounce" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"></path>
                    </svg>
                    <span className="text-2xl font-black tracking-wider uppercase">SOS</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Headline & Subtitle */}
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Get Help Immediately</h2>
            <p className="text-sm text-gray-500 mb-8 max-w-sm">
              Press the SOS button or choose one of the direct hotlines below for immediate assistance.
            </p>

            {/* Two Primary Action Cards matching Screen 9 */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
              {/* Call Police Card */}
              <a
                href="tel:112"
                className="p-4 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 transition flex items-center gap-3.5 group"
              >
                <div className="w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 6h2v2h-2V7zm0 4h2v6h-2v-6z"></path>
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-semibold text-red-600 uppercase tracking-wide">Police Emergency</div>
                  <div className="font-bold text-slate-900 text-base">Dial 112 / 100</div>
                  <div className="text-[11px] text-slate-500">24/7 Police Dispatch</div>
                </div>
              </a>

              {/* Call Women Helpline Card */}
              <a
                href="tel:1091"
                className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 transition flex items-center gap-3.5 group"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"></path>
                  </svg>
                </div>
                <div>
                  <div className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Women Helpline</div>
                  <div className="font-bold text-slate-900 text-base">Dial 1091</div>
                  <div className="text-[11px] text-slate-500">Toll-free emergency help</div>
                </div>
              </a>
            </div>

            {/* Helpline 108 Ambulance */}
            <div className="mt-4 pt-4 border-t border-slate-100 w-full flex items-center justify-between text-xs text-slate-500">
              <span>Ambulance: <a href="tel:108" className="font-bold text-slate-800 hover:text-red-600">108</a></span>
              <span>Childline: <a href="tel:1098" className="font-bold text-slate-800 hover:text-emerald-700">1098</a></span>
              <span>National Helpline: <a href="tel:181" className="font-bold text-slate-800 hover:text-emerald-700">181</a></span>
            </div>
          </section>
        )}

        {/* BEGIN: Screen 10 - Trusted Contacts */}
        {(activeTab === 'both' || activeTab === 'contacts') && (
          <section
            className={`${
              activeTab === 'contacts' ? 'lg:col-span-12 max-w-3xl mx-auto' : 'lg:col-span-6'
            } bg-white border border-gray-200/90 rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col justify-between`}
            data-purpose="trusted-contacts-screen"
          >
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Trusted Contacts</h2>
                  <p className="text-xs text-gray-500 mt-0.5">Contacts who receive your live distress broadcasts</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenAddContactModal}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition flex items-center gap-1.5"
                >
                  <span>+ Add Contact</span>
                </button>
              </div>

              {/* Contacts List */}
              <div className="space-y-3">
                {contacts.map((contact) => (
                  <div
                    key={contact.id}
                    className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm shrink-0 border border-emerald-300 overflow-hidden">
                        {contact.avatar ? (
                          <img src={contact.avatar} alt={contact.name} className="w-full h-full object-cover" />
                        ) : (
                          contact.name.charAt(0)
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{contact.name}</div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">{contact.phone}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            {contact.relationship}
                          </span>
                          {contact.is_active && (
                            <span className="text-[10px] text-slate-400 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Active
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${contact.phone}`}
                        className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
                        title="Call"
                      >
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20">
                          <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"></path>
                        </svg>
                      </a>
                      <a
                        href={`sms:${contact.phone}?body=SafeHer Route Alert: I am tracking my live safe route.`}
                        className="p-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                        title="Send SMS"
                      >
                        <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                        </svg>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(contact.id, contact.name)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 transition"
                        title="Delete Contact"
                      >
                        <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                          <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Share Live Location Button */}
            <div className="mt-6 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('share')}
                className="w-full py-3 rounded-xl border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2"
              >
                <span>🔗 Share Live Location with Circle</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
