import React, { useRef } from 'react';
import { PrivacyInfo } from '../components/PrivacyInfo';
import { ArrowRight } from 'lucide-react';
import { Logo } from '../components/Logo';
import journey from '../art/journey.webp';

interface IntroScreenProps {
  onGetStarted: () => void;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({ onGetStarted }) => {
  const privacy = useRef<HTMLDialogElement>(null);
  return <div className="welcome-page">
    <div className="welcome-panel intro-panel">
      <div className="intro-copy">
        <Logo withWordmark={false} size={138} className="intro-mark" />
        <h1 className="font-extrabold tracking-[-0.055em] leading-tight text-slate-950">
          SafeHer <span className="text-brand-700">Route</span>
        </h1>
        <p className="mt-1 font-semibold text-slate-800 text-base lg:text-[clamp(1.125rem,1.6vw,1.875rem)] lg:leading-snug">Safer Journeys. Smarter Choices.</p>
        <p className="mx-auto mt-3 max-w-sm text-sm lg:mx-0 lg:max-w-[24em] lg:text-[clamp(1rem,1.18vw,1.375rem)] leading-relaxed text-slate-600">
          Safer routes, trusted contacts and emergency support, so you can travel with confidence.
        </p>
      </div>
      <img fetchPriority="high" src={journey} alt="" width="1536" height="1024" className="intro-scene" />
      <div className="intro-actions">
        <button type="button" onClick={onGetStarted} className="primary-action lg:max-w-[clamp(19rem,24vw,28rem)] lg:py-4 lg:text-[clamp(1rem,1.15vw,1.25rem)]">
          Get Started <ArrowRight size={20} aria-hidden="true" />
        </button>
        <p className="mt-3 text-xs text-slate-600 lg:text-[clamp(.75rem,.88vw,1rem)]">
          <button type="button" onClick={() => privacy.current?.showModal()} className="font-semibold underline underline-offset-2">
            Privacy &amp; location information
          </button>
        </p>
      </div>
      <footer className="px-4 py-5 text-center text-[11px] leading-5 text-slate-500 lg:col-span-full lg:row-start-5 lg:text-[clamp(.75rem,.88vw,1rem)]">
        SafeHer Route – An independent safety navigation platform.{' '}
        <span className="block lg:inline">© 2026 SafeHer Route. All rights reserved.</span>
      </footer>
    </div>
    <dialog ref={privacy} aria-labelledby="privacy-heading"
      className="m-auto w-[500px] max-w-[94vw] max-h-[90dvh] overflow-auto rounded-3xl bg-white p-6 text-slate-900 backdrop:bg-black/50">
      <h2 id="privacy-heading" className="mb-4 text-xl font-bold">Privacy &amp; location</h2>
      <PrivacyInfo />
      <button type="button" className="primary-action mt-5" onClick={() => privacy.current?.close()}>Close</button>
    </dialog>
  </div>;
};
