import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Logo } from '../components/Logo';
import journey from '../art/journey.webp';

interface IntroScreenProps {
  onGetStarted: () => void;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({ onGetStarted }) => (
  <div className="welcome-page">
    <div className="welcome-panel intro-panel">
      <div className="intro-copy">
        <Logo withWordmark={false} size={138} className="intro-mark" />
        <h1 className="font-extrabold tracking-[-0.055em] leading-tight text-slate-950">
          SafeHer <span className="text-brand-700">Route</span>
        </h1>
        <p className="mt-1 font-semibold text-slate-800 text-base lg:text-xl">Safer Journeys. Smarter Choices.</p>
        <p className="mx-auto mt-3 max-w-sm text-sm lg:mx-0 lg:text-base leading-relaxed text-slate-600">
          Safer routes, trusted contacts and emergency support, so you can travel with confidence.
        </p>
      </div>
      <img src={journey} alt="" width="1536" height="1024" className="intro-scene" />
      <div className="intro-actions">
        <button type="button" onClick={onGetStarted} className="primary-action lg:max-w-xs">
          Get Started <ArrowRight size={20} aria-hidden="true" />
        </button>
        <p className="mt-3 text-xs text-slate-600">By continuing, you agree to our Privacy Policy.</p>
      </div>
      <footer className="px-4 py-5 text-center text-[11px] leading-5 text-slate-500 lg:col-span-2 lg:text-xs">
        SafeHer Route – An independent safety navigation platform.{' '}
        <span className="block lg:inline">© 2026 SafeHer Route. All rights reserved.</span>
      </footer>
    </div>
  </div>
);
