import React, { useState } from 'react';
import { ScreenType } from '../types';

interface LandingPageProps {
  onNavigate: (screen: ScreenType) => void;
  onOpenSos: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate, onOpenSos }) => {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  return (
    <div className="flex flex-col min-h-[calc(100vh-5rem)] justify-between hero-glow pb-16">
      {/* Auth Modal (Login / Sign Up) */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-slate-900">
                {authMode === 'login' ? 'Welcome to SafeHer' : 'Create an Account'}
              </h3>
              <button
                onClick={() => setShowAuthModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl"
              >
                &times;
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  defaultValue="priya@email.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  defaultValue="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-500"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAuthModal(false);
                  onNavigate('home');
                }}
                className="w-full py-2.5 bg-brand-dark hover:bg-brand-900 text-white font-semibold rounded-xl text-sm transition mt-2 shadow-sm"
              >
                {authMode === 'login' ? 'Sign In as Priya' : 'Get Started'}
              </button>
              <div className="text-center text-xs text-slate-500 pt-2">
                {authMode === 'login' ? (
                  <span>
                    New here?{' '}
                    <button
                      onClick={() => setAuthMode('signup')}
                      className="text-brand-700 font-semibold hover:underline"
                    >
                      Sign Up
                    </button>
                  </span>
                ) : (
                  <span>
                    Already registered?{' '}
                    <button
                      onClick={() => setAuthMode('login')}
                      className="text-brand-700 font-semibold hover:underline"
                    >
                      Login
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Hero */}
      <main className="flex-grow flex flex-col justify-center relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 w-full">
          {/* Hero Section matching Screen 1 */}
          <section aria-label="Hero Overview" className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-4 items-center mb-10 lg:mb-14">
            {/* Left Copy Column */}
            <div className="lg:col-span-5 flex flex-col items-start text-left z-10">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-slate-900 tracking-tight leading-[1.15]">
                SafeHer <span className="text-brand-600">Route</span>
              </h1>
              <p className="text-xl sm:text-2xl font-bold text-slate-800 mt-2 tracking-tight">
                Safer Journeys. Smarter Choices.
              </p>
              <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-md">
                AI-powered navigation, community alerts and emergency support for a safer tomorrow.
              </p>

              {/* Action CTA Buttons */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full text-base font-semibold text-white bg-brand-dark hover:bg-brand-900 shadow-md shadow-brand-950/10 transition-all hover:translate-x-0.5"
                >
                  <span>Get Started</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path d="M14 5l7 7m0 0l-7 7m7-7H3" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('features');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center px-6 py-3.5 rounded-full text-base font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 transition-colors shadow-xs"
                >
                  Learn More
                </button>
              </div>
            </div>

            {/* Right Hero Graphic Canvas */}
            <div className="lg:col-span-7 relative flex justify-center items-center w-full min-h-[360px] sm:min-h-[440px]" data-purpose="hero-illustration">
              <div className="relative w-full h-[380px] sm:h-[460px] max-w-2xl flex items-center justify-center">
                <svg className="w-full h-full" fill="none" viewBox="0 0 720 480" xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient id="skyGrad" x1="0%" x2="100%" y1="0%" y2="100%">
                      <stop offset="0%" stopColor="#f0fdf4"></stop>
                      <stop offset="100%" stopColor="#dcfce7"></stop>
                    </linearGradient>
                    <linearGradient id="roadGrad" x1="0%" x2="100%" y1="100%" y2="0%">
                      <stop offset="0%" stopColor="#10b981"></stop>
                      <stop offset="50%" stopColor="#34d399"></stop>
                      <stop offset="100%" stopColor="#6ee7b7"></stop>
                    </linearGradient>
                  </defs>

                  {/* Gentle rolling hills */}
                  <ellipse cx="480" cy="360" fill="#e2fbe8" rx="360" ry="160"></ellipse>
                  <ellipse cx="640" cy="380" fill="#cbf7d8" rx="220" ry="120"></ellipse>

                  {/* Skyline / Trees */}
                  <g fill="#86efac" opacity="0.6">
                    <rect height="40" rx="3" width="16" x="520" y="240"></rect>
                    <rect height="60" rx="3" width="22" x="545" y="220"></rect>
                    <rect height="30" rx="3" width="18" x="575" y="250"></rect>
                    <rect height="45" rx="3" width="26" x="605" y="235"></rect>
                    <circle cx="430" cy="285" fill="#86efac" r="24"></circle>
                    <circle cx="460" cy="290" fill="#4ade80" r="18"></circle>
                    <circle cx="390" cy="300" fill="#a7f3d0" r="20"></circle>
                  </g>

                  {/* Glowing Safe Pathway */}
                  <path d="M120 480 C 260 460, 240 370, 360 340 C 460 310, 480 250, 540 180" fill="none" stroke="#10b981" strokeLinecap="round" strokeOpacity="0.85" strokeWidth="56"></path>
                  <path d="M120 480 C 260 460, 240 370, 360 340 C 460 310, 480 250, 540 180" fill="none" stroke="#ffffff" strokeDasharray="14 14" strokeLinecap="round" strokeWidth="4"></path>

                  {/* Red Pin on Route */}
                  <g transform="translate(528, 120)">
                    <ellipse cx="14" cy="46" fill="#000000" fillOpacity="0.15" rx="10" ry="4"></ellipse>
                    <path d="M14 0 C6.268 0 0 6.268 0 14 C0 24.5 14 42 14 42 C14 42 28 24.5 28 14 C28 6.268 21.732 0 14 0 Z" fill="#ef4444"></path>
                    <circle cx="14" cy="14" fill="#ffffff" r="5.5"></circle>
                  </g>

                  {/* Secondary Safe Zone Marker */}
                  <g transform="translate(380, 270)">
                    <ellipse cx="10" cy="32" fill="#000000" fillOpacity="0.1" rx="8" ry="3"></ellipse>
                    <path d="M10 0 C4.477 0 0 4.477 0 10 C0 17.5 10 30 10 30 C10 30 20 17.5 20 10 C20 4.477 15.523 0 10 0 Z" fill="#10b981"></path>
                    <circle cx="10" cy="10" fill="#ffffff" r="4"></circle>
                  </g>
                </svg>

                {/* Female Traveler with Backpack & Smartphone */}
                <div className="absolute left-10 sm:left-24 bottom-2 sm:bottom-4 w-60 sm:w-72 h-[340px] pointer-events-none z-20">
                  <svg className="w-full h-full drop-shadow-xl" fill="none" viewBox="0 0 240 320" xmlns="http://www.w3.org/2000/svg">
                    <path d="M70 70 C 40 100, 30 180, 60 210 C 75 190, 85 150, 85 120 Z" fill="#1e293b"></path>
                    <path d="M92 140 C 85 160, 80 220, 85 280 L 140 280 C 145 220, 140 170, 130 140 Z" fill="#ea580c"></path>
                    <path d="M55 130 C 50 160, 52 210, 75 225 C 80 200, 78 150, 70 130 Z" fill="#064e3b" stroke="#047857" strokeWidth="2"></path>
                    <rect fill="#065f46" height="40" rx="6" width="22" x="52" y="145"></rect>
                    <ellipse cx="106" cy="85" fill="#fed7aa" rx="18" ry="24" transform="rotate(10 106 85)"></ellipse>
                    <path d="M95 62 C 105 50, 130 55, 126 80 C 118 78, 105 74, 95 62 Z" fill="#0f172a"></path>
                    <path d="M118 82 Q 124 84 121 89" fill="none" stroke="#9a3412" strokeWidth="2"></path>
                    <path d="M125 150 C 140 170, 160 180, 175 165 C 165 155, 145 140, 125 150 Z" fill="#fed7aa"></path>
                    <rect fill="#1e293b" height="30" rx="3" stroke="#ffffff" strokeWidth="1.5" transform="rotate(-15 168 140)" width="16" x="168" y="140"></rect>
                    <rect fill="#34d399" height="20" rx="1.5" transform="rotate(-15 171 144)" width="10" x="171" y="144"></rect>
                  </svg>
                </div>
              </div>
            </div>
          </section>

          {/* 4 Feature Cards matching Stitch UI Screen 1 */}
          <section id="features" aria-label="SafeHer Core Features" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Card 1: Safe Navigation */}
            <article
              onClick={() => onNavigate('home')}
              className="bg-white rounded-2xl p-6 border border-slate-100 custom-shadow-card hover:shadow-lg transition-all duration-200 text-center flex flex-col items-center group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-brand-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-1.5">Safe Navigation</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-[210px]">
                Choose safer, faster and shorter routes.
              </p>
            </article>

            {/* Card 2: Nearby Facilities */}
            <article
              onClick={() => onNavigate('facilities')}
              className="bg-white rounded-2xl p-6 border border-slate-100 custom-shadow-card hover:shadow-lg transition-all duration-200 text-center flex flex-col items-center group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-brand-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                  <rect height="20" rx="2" ry="2" width="16" x="4" y="2"></rect>
                  <path d="M9 22v-4h6v4"></path>
                  <line x1="8" x2="8.01" y1="6" y2="6"></line>
                  <line x1="16" x2="16.01" y1="6" y2="6"></line>
                  <line x1="12" x2="12.01" y1="6" y2="6"></line>
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-1.5">Nearby Facilities</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-[210px]">
                Find police stations, hospitals and more.
              </p>
            </article>

            {/* Card 3: SOS Support */}
            <article
              onClick={onOpenSos}
              className="bg-white rounded-2xl p-6 border border-slate-100 custom-shadow-card hover:shadow-lg transition-all duration-200 text-center flex flex-col items-center group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-4 relative group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
                  <path clipRule="evenodd" d="M12 1.5l8.5 4.25v6.2c0 5.48-3.62 10.6-8.5 12.05-4.88-1.45-8.5-6.57-8.5-12.05V5.75L12 1.5zm0 5.5a1.2 1.2 0 00-1.2 1.2v3.6a1.2 1.2 0 102.4 0V8.2A1.2 1.2 0 0012 7zm0 7.8a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6z" fillRule="evenodd"></path>
                </svg>
                <span className="absolute -top-1 -right-1 bg-red-600 text-[10px] font-black text-white px-1.5 py-0.5 rounded-full shadow-xs">
                  SOS!
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-1.5">SOS Support</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-[210px]">
                Quick emergency assistance.
              </p>
            </article>

            {/* Card 4: Community Alerts */}
            <article
              onClick={() => onNavigate('alerts')}
              className="bg-white rounded-2xl p-6 border border-slate-100 custom-shadow-card hover:shadow-lg transition-all duration-200 text-center flex flex-col items-center group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-brand-600 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                  <path d="M2 8c0-2.2 1.8-4 4-4" strokeDasharray="2 2"></path>
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-1.5">Community Alerts</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-[210px]">
                Stay informed with verified alerts.
              </p>
            </article>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand-500 inline-block"></span>
            <p>© 2025 SafeHer Route. Empowering women with secure mobility.</p>
          </div>
          <div className="flex items-center space-x-6">
            <button onClick={() => alert('SafeHer Privacy Policy: Your GPS and live locations are encrypted and only accessible to trusted contacts during active sharing.')} className="hover:text-slate-800 transition-colors">Privacy Policy</button>
            <button onClick={() => alert('Emergency Helplines: Police 112, Women Helpline 1091, Ambulance 108.')} className="hover:text-slate-800 transition-colors font-semibold text-rose-600">Emergency Helplines</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
