import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';

interface SOSDistressModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Fired when the user activates emergency mode (used to flag the UI). This
  // does NOT mean anyone was contacted — SafeHer never sends anything on its own.
  onActivated?: () => void;
  // Take the user to the live-location sharing screen (Trusted Contacts +
  // WhatsApp), where THEY choose a contact and press Send themselves.
  onShareLocation?: () => void;
}

// Fetch one real GPS fix. Resolves null if location is unavailable or denied —
// we never substitute a placeholder location for an emergency.
function getGpsOnce(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}

export const SOSDistressModal: React.FC<SOSDistressModalProps> = ({
  isOpen,
  onClose,
  onActivated,
  onShareLocation
}) => {
  const [countdown, setCountdown] = useState(5);
  const [isActive, setIsActive] = useState(false);
  // The real GPS fix captured at the moment of activation (null = unavailable).
  const [fix, setFix] = useState<{ lat: number; lng: number } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<any>(null);

  // Play siren beep via Web Audio API
  const playSirenBeep = () => {
    try {
      if (!soundEnabled) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.25);

      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (e) {
      // Audio might be blocked by browser policy until user gesture
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setCountdown(5);
      setIsActive(false);
      setFix(null);
      clearInterval(intervalRef.current);
      return;
    }

    // Start 5-second countdown. When it elapses we OPEN the emergency actions —
    // we never send anything automatically.
    intervalRef.current = setInterval(() => {
      setCountdown((prev) => {
        playSirenBeep();
        if (prev <= 1) {
          clearInterval(intervalRef.current);
          activateEmergencyMode();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [isOpen, soundEnabled]);

  // Reveal the emergency action panel. This records an in-app SOS marker for the
  // user's own session only — it does NOT contact police or message contacts.
  const activateEmergencyMode = async () => {
    clearInterval(intervalRef.current);
    setIsActive(true);
    // Capture a fresh, real GPS fix for the record and the on-screen readout.
    const gps = await getGpsOnce();
    setFix(gps);
    if (gps) {
      try {
        await api.triggerSOS({ lat: gps.lat, lng: gps.lng, location_name: 'Current location' });
      } catch (e) {
        // A logging failure must never block the on-screen emergency actions.
        console.warn('SOS marker could not be recorded locally:', e);
      }
    }
    if (onActivated) onActivated();
  };

  const handleCancel = async () => {
    clearInterval(intervalRef.current);
    try {
      await api.cancelSOS();
    } catch (e) {}
    onClose();
  };

  const handleShare = () => {
    onClose();
    if (onShareLocation) onShareLocation();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-red-950/80 backdrop-blur-md">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border-2 border-red-500 text-center animate-in zoom-in-95 duration-200">
        {!isActive ? (
          <div>
            <div className="relative w-32 h-32 mx-auto my-4 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-red-100 animate-ping opacity-60"></div>
              <div className="relative w-28 h-28 rounded-full bg-red-600 text-white flex flex-col items-center justify-center shadow-xl">
                <span className="text-4xl font-black">{countdown}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider">Sec</span>
              </div>
            </div>

            <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">
              EMERGENCY SOS
            </h2>
            <p className="text-sm text-slate-600 mb-6 max-w-sm mx-auto">
              In a moment SafeHer will open your emergency actions — <strong>call 112</strong> and
              <strong> share your live location</strong> with a trusted contact. SafeHer does not
              contact anyone on its own; you choose and send.
            </p>

            <div className="flex items-center justify-center gap-4 mb-6 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-200 hover:bg-slate-50"
              >
                <span>{soundEnabled ? '🔊 Siren Sound On' : '🔇 Mute Siren'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-3.5 rounded-xl border-2 border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-sm transition"
              >
                Cancel (False Alarm)
              </button>
              <button
                type="button"
                onClick={activateEmergencyMode}
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-md transition"
              >
                Open Actions Now
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="relative w-20 h-20 mx-auto mb-4 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-red-100 animate-ping opacity-60"></div>
              <div className="relative w-16 h-16 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                <span className="text-2xl">🚨</span>
              </div>
            </div>

            <h2 className="text-2xl font-black text-slate-900 mb-2">
              Emergency mode — choose an action
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              Your live location is ready to share. Pick an action below — nothing is sent for you.
            </p>

            <div className="space-y-2 mb-5 text-left text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Your live GPS:</span>
                {fix ? (
                  <span className="font-mono text-slate-800">{fix.lat.toFixed(4)}, {fix.lng.toFixed(4)}</span>
                ) : (
                  <span className="font-semibold text-amber-600">Unavailable — enable location</span>
                )}
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Time:</span>
                <span className="text-slate-800 font-bold">{new Date().toLocaleTimeString()}</span>
              </div>
            </div>

            {/* Real emergency actions */}
            <div className="space-y-3">
              <a
                href="tel:112"
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm text-center flex items-center justify-center gap-2 transition"
              >
                📞 Call Police — 112
              </a>
              <button
                type="button"
                onClick={handleShare}
                className="w-full py-3.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5a] text-white font-bold text-sm flex items-center justify-center gap-2 transition"
              >
                📍 Share live location on WhatsApp
              </button>
            </div>

            {/* Honest disclaimer — this is a safety app, not an emergency dispatcher. */}
            <p className="mt-5 text-[11px] text-slate-500 leading-relaxed bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-left">
              <strong>Important:</strong> SafeHer does <strong>not</strong> automatically contact the
              police or send any messages. WhatsApp opens with your link ready — <strong>you</strong>{' '}
              must press Send. SafeHer is a safety aid, <strong>not a replacement for official
              emergency services</strong>. In a real emergency, call 112.
            </p>

            <button
              type="button"
              onClick={handleCancel}
              className="mt-4 w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm"
            >
              Dismiss / I'm Safe
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
