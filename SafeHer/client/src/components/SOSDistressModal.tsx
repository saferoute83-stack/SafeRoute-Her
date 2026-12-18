import React, { useEffect, useRef, useState } from 'react';
import { PhoneCall, Siren, Volume2, VolumeX } from 'lucide-react';
import { isSmsAvailable } from '../services/nativeSms';
import type { TrustedContact } from '../types';

export type EmergencyAction = 'sms' | 'whatsapp' | 'message';

interface Props {
  onClose: () => void;
  onShare: (action: EmergencyAction) => void;
  onContacts: () => void;
  contacts: TrustedContact[];
  contactsReady: boolean;
  busy: boolean;
}

export function SOSDistressModal({ onClose, onShare, onContacts, contacts, contactsReady, busy }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [seconds, setSeconds] = useState(5);
  const [sound, setSound] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const [position, setPosition] = useState<'pending' | 'ready' | 'missing'>('pending');
  const actions = seconds === 0;
  const sms = isSmsAvailable();

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      el.close();
      audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    if (actions) return;
    const timer = window.setTimeout(() => {
      if (sound) {
        try {
          const ctx = audio.current ??= new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.setValueAtTime(800, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.25);
          gain.gain.setValueAtTime(0.18, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.25);
        } catch { /* Audio may require a gesture. Actions remain available. */ }
      }
      setSeconds(seconds - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [actions, seconds, sound]);

  // Opening the local action panel must never publish coordinates. Only an
  // explicit share action creates a scoped tracking link via the sharing API.
  useEffect(() => {
    if (!actions) return;
    dialog.current?.focus();
    let cancelled = false;
    const unavailable = () => { if (!cancelled) setPosition('missing'); };
    if (!navigator.geolocation) unavailable();
    else navigator.geolocation.getCurrentPosition(
      () => { if (!cancelled) setPosition('ready'); }, unavailable,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
    return () => { cancelled = true; };
  }, [actions]);

  const hasContacts = contactsReady && contacts.length > 0;
  const actionClass = 'w-full min-h-12 rounded-xl px-3 py-3 text-sm font-bold flex items-center justify-center gap-2';
  return (
    <dialog ref={dialog} aria-labelledby="emergency-title" onCancel={onClose} tabIndex={-1}
      className="m-auto max-h-[94dvh] w-[420px] max-w-[94vw] overflow-y-auto overscroll-contain rounded-3xl bg-white text-center text-slate-900 shadow-2xl backdrop:bg-red-950/75 backdrop:backdrop-blur-sm">
      <div className="space-y-3 px-4 pt-5 sm:px-7 sm:pt-7">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-red-600 text-3xl font-bold text-white ring-4 ring-red-100 motion-safe:animate-sos-pulse">
          {actions ? <Siren size={32} aria-hidden /> : seconds}
        </div>
        <h2 id="emergency-title" className="text-xl font-bold">{actions ? 'Emergency actions' : 'Emergency SOS'}</h2>
        {!actions ? <>
          <p className="text-sm text-slate-600">Choose an action when the countdown ends. The timer alone won’t call or message anyone.</p>
          <button type="button" className="mx-auto flex min-h-11 items-center gap-2 text-sm font-semibold"
            aria-pressed={sound} onClick={() => setSound(value => !value)}>
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />} Siren sound {sound ? 'on' : 'off'}
          </button>
          <button type="button" className={actionClass + ' bg-red-600 text-white'} onClick={() => setSeconds(0)}>Open Actions Now</button>
        </> : <>
          <a href="tel:112" className={actionClass + ' bg-red-600 text-white'}><PhoneCall size={18} />Call 112</a>
          <p className="text-sm text-slate-600" role="status">
            {position === 'ready' ? 'GPS ready for live sharing.' : position === 'pending'
              ? 'Checking your location…' : 'Location unavailable. You can still call or send a help message.'}
          </p>
          {busy ? <p role="status" className="text-sm">Check the current sharing status in SOS before sending again.</p> : hasContacts ? <>
            <p className="break-words text-sm font-semibold">Trusted contacts · {contacts.map(c => c.name).join(', ')}</p>
            {position === 'ready' && <>
              <button type="button" className={actionClass + ' bg-brand-700 text-white'}
                onClick={() => onShare(sms ? 'sms' : 'whatsapp')}>
                {sms ? 'Text all contacts now with live location' : 'Share live location on WhatsApp'}
              </button>
              <p className="text-xs leading-relaxed text-slate-600">
                {sms ? 'Sends SMS directly to valid numbers from this device. Carrier charges may apply.'
                  : 'Press Send in each WhatsApp chat, then return here for the next contact.'}
              </p>
            </>}
            <button type="button" className={actionClass + ' border border-slate-300 text-brand-700'}
              onClick={() => onShare('message')}>Open WhatsApp without location</button>
          </> : (
            <button type="button" className={actionClass + ' bg-brand-700 text-white'} onClick={onContacts}>
              {contactsReady ? 'Set up trusted contacts' : 'Check trusted contacts'}
            </button>
          )}
          <p className="text-xs text-slate-500">SafeHer cannot dispatch emergency services. Call 112 for urgent help in India.</p>
        </>}
      </div>
      <div className="sticky bottom-0 bg-white px-4 py-4 sm:px-7">
        <button type="button" onClick={onClose} className={actionClass + ' bg-slate-800 text-white'}>
          {actions ? "Dismiss / I'm Safe" : 'Cancel (False Alarm)'}
        </button>
      </div>
    </dialog>
  );
}
