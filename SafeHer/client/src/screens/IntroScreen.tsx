import React from 'react';

interface IntroScreenProps {
  onGetStarted: () => void;
}

/* ------------------------------------------------------------------ *
 * Approved copy (single source of truth — mobile + desktop share it) *
 * ------------------------------------------------------------------ */
const TAGLINE = 'Safer Journeys. Smarter Choices.';
// Honest subtitle: names only features that actually exist (no AI / community alerts).
const SUBTITLE =
  'Safer routes, trusted contacts and emergency support, so you can travel with confidence.';
const FOOTER_LINE1 = 'SafeHer Route – An independent safety navigation platform.';
const FOOTER_LINE2 = '© 2026 SafeHer Route. All rights reserved.';

/* ------------------------------------------------------------------ *
 * Shield brand mark — forest-green gradient with a winding road.      *
 * Hand-built vector, so it matches the reference exactly at any size. *
 * ------------------------------------------------------------------ */
const ShieldLogo: React.FC<{ size?: number; className?: string }> = ({ size = 88, className }) => (
  <svg
    width={size}
    height={size * 1.08}
    viewBox="0 0 96 104"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <defs>
      <linearGradient id="shieldBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#22c55e" />
        <stop offset="0.55" stopColor="#16a34a" />
        <stop offset="1" stopColor="#14532d" />
      </linearGradient>
      <linearGradient id="shieldSheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
        <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
    </defs>
    {/* body */}
    <path
      d="M48 4 L86 18 V50 C86 76 68 92 48 100 C28 92 10 76 10 50 V18 Z"
      fill="url(#shieldBody)"
      stroke="#0b3d23"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    {/* top-left sheen for depth */}
    <path d="M48 4 L86 18 V50 C86 76 68 92 48 100 C28 92 10 76 10 50 V18 Z" fill="url(#shieldSheen)" />
    {/* rolling hills behind the road */}
    <path
      d="M15 66 q13 -11 30 -5 q14 5 29 -3 l5 3 C78 84 64 94 48 100 C32 94 19 84 14 69 Z"
      fill="#0f5132"
      opacity="0.35"
    />
    {/* winding road */}
    <path
      d="M48 90 C40 76 56 66 48 52 C42 42 52 34 48 24"
      stroke="#ffffff"
      strokeWidth="8"
      strokeLinecap="round"
      fill="none"
      opacity="0.97"
    />
    <path
      d="M48 90 C40 76 56 66 48 52 C42 42 52 34 48 24"
      stroke="#15803d"
      strokeWidth="2"
      strokeDasharray="3 6"
      strokeLinecap="round"
      fill="none"
    />
  </svg>
);

/* ------------------------------------------------------------------ *
 * Hero illustration.                                                  *
 *                                                                     *
 * >>> SWAP POINT <<<                                                  *
 * This is a high-fidelity VECTOR PLACEHOLDER of the approved scene    *
 * (woman + backpack + phone, mint cityscape, winding road, 2 pins).   *
 * When the real artwork is uploaded, replace the <svg>…</svg> return  *
 * below with a single <img>, e.g.:                                    *
 *   return <img src="/assets/hero-landing.png" alt="…" className={className} />;  *
 * Nothing else in this file needs to change.                          *
 * ------------------------------------------------------------------ */
const HeroIllustration: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 360 300"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="A woman walking safely while using the SafeHer Route app"
    preserveAspectRatio="xMidYMax meet"
  >
    <defs>
      <linearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ecfdf5" />
        <stop offset="0.6" stopColor="#d1fae5" />
        <stop offset="1" stopColor="#bbf7d0" />
      </linearGradient>
      <linearGradient id="roadGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#bbf7d0" />
        <stop offset="1" stopColor="#86efac" />
      </linearGradient>
    </defs>

    {/* sky / background */}
    <rect x="0" y="0" width="360" height="300" fill="url(#heroSky)" rx="22" />

    {/* far skyline (faint) */}
    <g fill="#86efac" opacity="0.55">
      <rect x="14" y="120" width="30" height="96" rx="4" />
      <rect x="48" y="96" width="34" height="120" rx="4" />
      <rect x="86" y="132" width="24" height="84" rx="4" />
      <rect x="250" y="110" width="30" height="106" rx="4" />
      <rect x="284" y="92" width="34" height="124" rx="4" />
      <rect x="322" y="128" width="24" height="88" rx="4" />
    </g>
    {/* near skyline */}
    <g fill="#4ade80" opacity="0.6">
      <rect x="112" y="150" width="22" height="66" rx="3" />
      <rect x="226" y="146" width="22" height="70" rx="3" />
    </g>
    {/* windows */}
    <g fill="#ffffff" opacity="0.65">
      <rect x="56" y="108" width="6" height="6" /><rect x="68" y="108" width="6" height="6" />
      <rect x="56" y="122" width="6" height="6" /><rect x="68" y="122" width="6" height="6" />
      <rect x="292" y="104" width="6" height="6" /><rect x="304" y="104" width="6" height="6" />
      <rect x="292" y="118" width="6" height="6" /><rect x="304" y="118" width="6" height="6" />
    </g>

    {/* trees */}
    <g>
      <rect x="150" y="196" width="6" height="22" fill="#15803d" />
      <circle cx="153" cy="190" r="17" fill="#22c55e" />
      <rect x="236" y="198" width="6" height="20" fill="#15803d" />
      <circle cx="239" cy="193" r="14" fill="#16a34a" />
    </g>

    {/* ground + perspective road */}
    <rect x="0" y="214" width="360" height="86" fill="#a7f3d0" />
    <path d="M150 300 L172 218 H188 L210 300 Z" fill="url(#roadGrad)" />
    <path d="M180 300 L180 218" stroke="#ffffff" strokeWidth="4" strokeDasharray="10 12" strokeLinecap="round" />

    {/* location pins */}
    <g>
      <path d="M96 92 c0 13 -11 19 -11 30 c0 0 -11 -17 -11 -30 a11 11 0 1 1 22 0 Z" transform="translate(-11,-8)" fill="#ef4444" />
      <circle cx="74" cy="83" r="4" fill="#ffffff" />
    </g>
    <g>
      <path d="M278 78 c0 13 -11 19 -11 30 c0 0 -11 -17 -11 -30 a11 11 0 1 1 22 0 Z" transform="translate(-11,-8)" fill="#16a34a" />
      <circle cx="256" cy="69" r="4" fill="#ffffff" />
    </g>

    {/* woman — three-quarter back, long hair, backpack, holding phone */}
    <g>
      {/* legs */}
      <rect x="170" y="238" width="11" height="40" rx="5" fill="#334155" />
      <rect x="184" y="238" width="11" height="40" rx="5" fill="#1e293b" />
      {/* shoes */}
      <rect x="166" y="274" width="17" height="8" rx="4" fill="#0f172a" />
      <rect x="183" y="274" width="17" height="8" rx="4" fill="#0f172a" />
      {/* coat */}
      <path d="M166 182 q17 -12 36 0 l6 62 h-48 Z" fill="#c2630f" />
      {/* backpack */}
      <rect x="162" y="182" width="19" height="42" rx="8" fill="#16a34a" />
      <rect x="167" y="194" width="9" height="15" rx="3" fill="#0f5132" />
      {/* arm + phone */}
      <rect x="198" y="190" width="11" height="32" rx="5.5" fill="#c2630f" transform="rotate(20 203 206)" />
      <rect x="212" y="182" width="12" height="18" rx="2.5" fill="#0f172a" />
      <rect x="214" y="185" width="8" height="12" rx="1.5" fill="#4ade80" />
      {/* head + long hair */}
      <circle cx="184" cy="168" r="14" fill="#f1c7a7" />
      <path
        d="M168 166 q0 -20 16 -20 q16 0 16 20 q0 11 -4 26 q-3 -10 -5 -10 q0 8 -3 13 q-3 -8 -4 -13 q-1 5 -4 13 q-3 -8 -4 -16 q-3 3 -4 10 q-4 -16 0 -33 Z"
        fill="#2f2420"
      />
    </g>
  </svg>
);

/**
 * Pre-authentication welcome / landing screen.
 * Shown once before the AuthScreen; "Get Started" advances into sign in.
 * Mobile keeps the approved reference composition; desktop is a proper
 * wide two-column hero with the same branding, colors and content.
 */
export const IntroScreen: React.FC<IntroScreenProps> = ({ onGetStarted }) => {
  return (
    <div className="relative flex-1 w-full overflow-hidden bg-gradient-to-b from-emerald-50 via-emerald-50/50 to-white">
      {/* soft decorative glow (desktop) */}
      <div className="pointer-events-none absolute -top-24 -right-24 hidden h-96 w-96 rounded-full bg-emerald-200/40 blur-3xl lg:block" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 hidden h-96 w-96 rounded-full bg-emerald-100/50 blur-3xl lg:block" aria-hidden="true" />

      {/* ============================ MOBILE ============================ */}
      <div className="flex min-h-full flex-col px-5 pb-8 pt-8 lg:hidden">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center text-center">
          <ShieldLogo size={88} className="mb-4" />

          <h1 className="text-3xl font-extrabold tracking-tight">
            <span className="text-slate-800">SafeHer</span>{' '}
            <span className="text-emerald-600">Route</span>
          </h1>
          <p className="mt-2 text-sm font-bold text-slate-700">{TAGLINE}</p>
          <p className="mt-2 px-2 text-xs leading-relaxed text-slate-500">{SUBTITLE}</p>

          <div className="my-6 w-full">
            <HeroIllustration className="h-auto w-full" />
          </div>

          <button
            type="button"
            onClick={onGetStarted}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99]"
          >
            <span>Get Started</span>
            <span aria-hidden="true">&rarr;</span>
          </button>

          <p className="mt-3 text-[11px] text-slate-500">
            By continuing, you agree to our{' '}
            <span className="font-semibold text-emerald-700">Privacy Policy</span>.
          </p>

          <div className="mt-auto w-full pt-6">
            <div className="border-t border-slate-200/70 pt-4">
              <p className="text-[10px] leading-relaxed text-slate-400">
                {FOOTER_LINE1}
                <br />
                {FOOTER_LINE2}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ============================ DESKTOP =========================== */}
      <div className="relative hidden min-h-full flex-col lg:flex">
        <div className="flex flex-1 items-center justify-center px-10 xl:px-16">
          <div className="grid w-full max-w-6xl grid-cols-2 items-center gap-14">
            {/* left: brand + copy + CTA */}
            <div className="flex flex-col items-start text-left">
              <ShieldLogo size={76} className="mb-6" />
              <h1 className="text-5xl font-extrabold leading-tight tracking-tight xl:text-6xl">
                <span className="text-slate-800">SafeHer</span>{' '}
                <span className="text-emerald-600">Route</span>
              </h1>
              <p className="mt-4 text-xl font-bold text-slate-700">{TAGLINE}</p>
              <p className="mt-4 max-w-md text-base leading-relaxed text-slate-500">{SUBTITLE}</p>

              <button
                type="button"
                onClick={onGetStarted}
                className="mt-9 inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-10 py-4 text-base font-bold text-white shadow-xl shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.99]"
              >
                <span>Get Started</span>
                <span aria-hidden="true">&rarr;</span>
              </button>

              <p className="mt-4 text-xs text-slate-500">
                By continuing, you agree to our{' '}
                <span className="font-semibold text-emerald-700">Privacy Policy</span>.
              </p>
            </div>

            {/* right: illustration */}
            <div className="flex items-center justify-center">
              <HeroIllustration className="h-auto w-full max-w-xl drop-shadow-xl" />
            </div>
          </div>
        </div>

        {/* footer pinned to the bottom */}
        <footer className="px-10 pb-6 text-center">
          <p className="text-xs leading-relaxed text-slate-400">
            {FOOTER_LINE1} &nbsp;&middot;&nbsp; {FOOTER_LINE2}
          </p>
        </footer>
      </div>
    </div>
  );
};
