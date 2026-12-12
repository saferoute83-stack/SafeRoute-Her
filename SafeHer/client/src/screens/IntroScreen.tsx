import React from 'react';

interface IntroScreenProps {
  onGetStarted: () => void;
}

/**
 * Pre-authentication welcome / landing splash.
 * Shown once before the AuthScreen; "Get Started" advances into sign in.
 */
export const IntroScreen: React.FC<IntroScreenProps> = ({ onGetStarted }) => {
  return (
    <div className="flex-1 flex items-start sm:items-center justify-center p-4 sm:p-6 min-h-[calc(100vh-5rem)] bg-gradient-to-b from-emerald-50 via-emerald-50/40 to-white">
      <div className="w-full max-w-sm mx-auto flex flex-col items-center text-center pt-6 pb-8">
        {/* Shield logo with road */}
        <div className="mb-5">
          <svg width="88" height="96" viewBox="0 0 88 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <defs>
              <linearGradient id="shieldGrad" x1="44" y1="4" x2="44" y2="92" gradientUnits="userSpaceOnUse">
                <stop stopColor="#10b981" />
                <stop offset="1" stopColor="#047857" />
              </linearGradient>
            </defs>
            <path
              d="M44 4 L80 16 V46 C80 70 62 84 44 92 C26 84 8 70 8 46 V16 Z"
              fill="url(#shieldGrad)"
              stroke="#065f46"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* Road */}
            <path d="M44 80 C36 66 52 56 44 42 C38 32 48 26 44 16" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" fill="none" opacity="0.95" />
            <path d="M44 80 C36 66 52 56 44 42 C38 32 48 26 44 16" stroke="#065f46" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" fill="none" />
          </svg>
        </div>

        {/* Title */}
        <h1 className="text-3xl font-extrabold tracking-tight">
          <span className="text-slate-800">SafeHer</span> <span className="text-emerald-600">Route</span>
        </h1>
        <p className="mt-1.5 text-sm font-bold text-slate-700">Safer Journeys. Smarter Choices.</p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 px-4">
          AI-powered navigation, community alerts and emergency support for a safer tomorrow.
        </p>

        {/* Hero illustration */}
        <div className="w-full my-6">
          <svg viewBox="0 0 320 240" className="w-full h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A woman walking safely while using the SafeHer Route app">
            <defs>
              <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ecfdf5" />
                <stop offset="1" stopColor="#ffffff" />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width="320" height="240" fill="url(#sky)" rx="18" />

            {/* City skyline */}
            <g fill="#a7f3d0" opacity="0.9">
              <rect x="20" y="96" width="26" height="78" rx="3" />
              <rect x="50" y="74" width="30" height="100" rx="3" />
              <rect x="238" y="86" width="28" height="88" rx="3" />
              <rect x="270" y="104" width="26" height="70" rx="3" />
            </g>
            <g fill="#6ee7b7" opacity="0.9">
              <rect x="84" y="108" width="22" height="66" rx="3" />
              <rect x="214" y="110" width="22" height="64" rx="3" />
            </g>
            {/* windows */}
            <g fill="#ffffff" opacity="0.7">
              <rect x="56" y="82" width="5" height="5" /><rect x="66" y="82" width="5" height="5" />
              <rect x="56" y="94" width="5" height="5" /><rect x="66" y="94" width="5" height="5" />
              <rect x="244" y="96" width="5" height="5" /><rect x="254" y="96" width="5" height="5" />
            </g>

            {/* Trees */}
            <g>
              <rect x="123" y="150" width="5" height="18" fill="#92400e" />
              <circle cx="125.5" cy="146" r="14" fill="#34d399" />
              <rect x="196" y="152" width="5" height="16" fill="#92400e" />
              <circle cx="198.5" cy="148" r="12" fill="#10b981" />
            </g>

            {/* Ground / path */}
            <rect x="0" y="170" width="320" height="70" fill="#d1fae5" />
            <path d="M120 240 L150 176 H176 L210 240 Z" fill="#a7f3d0" />
            <path d="M163 240 L163 176" stroke="#ffffff" strokeWidth="3" strokeDasharray="6 8" />

            {/* Location pins */}
            <g>
              <path d="M95 70 c0 10 -9 15 -9 24 c0 0 -9 -14 -9 -24 a9 9 0 1 1 18 0 Z" transform="translate(-9,-6)" fill="#ef4444" />
              <circle cx="77" cy="63" r="3.2" fill="#ffffff" />
            </g>
            <g>
              <path d="M240 58 c0 10 -9 15 -9 24 c0 0 -9 -14 -9 -24 a9 9 0 1 1 18 0 Z" transform="translate(-9,-6)" fill="#059669" />
              <circle cx="222" cy="51" r="3.2" fill="#ffffff" />
            </g>

            {/* Woman (back view, backpack, phone) */}
            <g>
              {/* legs */}
              <rect x="150" y="196" width="9" height="30" rx="4" fill="#334155" />
              <rect x="162" y="196" width="9" height="30" rx="4" fill="#1e293b" />
              {/* shoes */}
              <rect x="147" y="224" width="14" height="6" rx="3" fill="#0f172a" />
              <rect x="161" y="224" width="14" height="6" rx="3" fill="#0f172a" />
              {/* coat */}
              <path d="M146 150 q14 -10 30 0 l4 50 h-38 Z" fill="#b45309" />
              {/* backpack */}
              <rect x="143" y="150" width="16" height="34" rx="7" fill="#059669" />
              <rect x="147" y="160" width="8" height="12" rx="3" fill="#065f46" />
              {/* arm holding phone */}
              <rect x="170" y="156" width="9" height="26" rx="4.5" fill="#b45309" transform="rotate(18 174 169)" />
              <rect x="181" y="150" width="9" height="14" rx="2" fill="#0f172a" />
              <rect x="182.5" y="152" width="6" height="10" rx="1" fill="#34d399" />
              {/* head + hair */}
              <circle cx="161" cy="140" r="12" fill="#f1c7a7" />
              <path d="M149 138 q0 -16 12 -16 q12 0 12 16 q0 8 -3 20 q-2 -8 -4 -8 q0 6 -2 10 q-2 -6 -3 -10 q-1 4 -3 10 q-2 -6 -3 -12 q-2 2 -3 8 q-3 -12 0 -26 Z" fill="#3b2a24" />
            </g>
          </svg>
        </div>

        {/* CTA */}
        <button
          type="button"
          onClick={onGetStarted}
          className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-sm shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Get Started</span>
          <span aria-hidden="true">→</span>
        </button>

        <p className="mt-3 text-[11px] text-slate-500">
          By continuing, you agree to our <span className="font-semibold text-emerald-700">Privacy Policy</span>.
        </p>

        <div className="mt-6 pt-4 border-t border-slate-200/70 w-full">
          <p className="text-[10px] leading-relaxed text-slate-400">
            SafeHer Route – An independent safety navigation platform.
            <br />© 2026 SafeHer Route. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
};
