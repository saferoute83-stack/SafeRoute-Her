import React, { useState } from 'react';
import { ScreenType, LiveSession } from '../types';
import { api } from '../services/api';

interface ShareLiveLocationProps {
  onNavigate: (screen: ScreenType) => void;
  session: LiveSession | null;
  onStopSharing: () => void;
}

export const ShareLiveLocation: React.FC<ShareLiveLocationProps> = ({
  onNavigate,
  session,
  onStopSharing
}) => {
  const [copied, setCopied] = useState(false);
  const shareId = session?.id || '7f3a9d24';
  const liveUrl = `${window.location.origin}/live/${shareId}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(liveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStop = async () => {
    if (window.confirm('Are you sure you want to stop sharing your live location?')) {
      await api.stopLiveSession(shareId);
      onStopSharing();
      onNavigate('home');
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 py-8 sm:py-12 pb-24">
      {/* Card Container matching Stitch UI Screen 5 */}
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Card Header */}
        <div className="px-6 sm:px-8 pt-7 pb-4 border-b border-slate-100 flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Share Live Location</h1>
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Active Link Notification Pill */}
          <div className="flex items-start p-3.5 sm:p-4 rounded-xl bg-emerald-50 border border-emerald-100 gap-3.5">
            <div className="mt-0.5 w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-emerald-950 leading-tight">Live location link is active</p>
              <p className="text-xs text-emerald-800/80 mt-0.5">Share this link with your trusted contact.</p>
            </div>
          </div>

          {/* Copyable Link Field */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider" htmlFor="shareLink">
              Live Location Link
            </label>
            <div className="relative flex items-center">
              <input
                id="shareLink"
                readOnly
                className="w-full bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-xl py-3 pl-4 pr-24 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none select-all font-mono"
                type="text"
                value={liveUrl}
              />
              <button
                type="button"
                id="copyButton"
                onClick={handleCopy}
                className="absolute right-2 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:text-emerald-700 hover:border-emerald-500 rounded-lg transition shadow-xs flex items-center gap-1"
                title="Copy to clipboard"
              >
                {copied ? (
                  <span className="text-emerald-600 font-bold">✓ Copied!</span>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect height="13" rx="2" ry="2" width="13" x="9" y="9"></rect>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Sharing Options / Status Details List matching Screen 5 */}
          <div className="space-y-4 pt-1">
            {/* Item 1: Manual Stop */}
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9"></circle>
                  <rect fill="currentColor" height="6" rx="1" width="6" x="9" y="9"></rect>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Manual stop</p>
                <p className="text-xs text-slate-500">Tap 'Stop Sharing' anytime</p>
              </div>
            </div>

            {/* Item 2: Auto-stop on arrival */}
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Auto-stop on arrival</p>
                <p className="text-xs text-slate-500">Stops when you reach your destination (reliably detected)</p>
              </div>
            </div>

            {/* Item 3: Link Expiry */}
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Link expiry</p>
                <p className="text-xs text-slate-500">Expires in 2 hours</p>
              </div>
            </div>

            {/* Item 4: Last known location */}
            <div className="flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 leading-snug">Last known location</p>
                <p className="text-xs text-slate-500">Near Central Street, Anna Nagar, Chennai</p>
              </div>
            </div>
          </div>

          {/* Quick Actions: Open Recipient View to Test & Danger Stop */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('recipient1')}
              className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm rounded-xl transition duration-150 shadow-xs flex items-center justify-center gap-2"
            >
              <span>👁 Open Recipient Live View (Screen 6/7)</span>
            </button>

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
