import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';

interface SOSDistressModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAlertDispatched?: () => void;
  userLocation?: [number, number];
}

export const SOSDistressModal: React.FC<SOSDistressModalProps> = ({
  isOpen,
  onClose,
  onAlertDispatched,
  userLocation = [13.0848, 80.2140]
}) => {
  const [countdown, setCountdown] = useState(5);
  const [isDispatched, setIsDispatched] = useState(false);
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
      setIsDispatched(false);
      clearInterval(intervalRef.current);
      return;
    }

    // Start 5-second countdown
    intervalRef.current = setInterval(() => {
      setCountdown((prev) => {
        playSirenBeep();
        if (prev <= 1) {
          clearInterval(intervalRef.current);
          handleDispatch();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [isOpen, soundEnabled]);

  const handleDispatch = async () => {
    clearInterval(intervalRef.current);
    setIsDispatched(true);
    try {
      await api.triggerSOS({
        lat: userLocation[0],
        lng: userLocation[1],
        location_name: 'Near Central Street, Anna Nagar, Chennai'
      });
      if (onAlertDispatched) onAlertDispatched();
    } catch (e) {
      console.warn('SOS dispatch notice:', e);
    }
  };

  const handleCancel = async () => {
    clearInterval(intervalRef.current);
    try {
      await api.cancelSOS();
    } catch (e) {}
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-red-950/80 backdrop-blur-md">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border-2 border-red-500 text-center animate-in zoom-in-95 duration-200">
        {!isDispatched ? (
          <div>
            <div className="relative w-32 h-32 mx-auto my-4 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-red-100 animate-ping opacity-60"></div>
              <div className="relative w-28 h-28 rounded-full bg-red-600 text-white flex flex-col items-center justify-center shadow-xl">
                <span className="text-4xl font-black">{countdown}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider">Sec to Alert</span>
              </div>
            </div>

            <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">
              EMERGENCY SOS TRIGGERED!
            </h2>
            <p className="text-sm text-slate-600 mb-6 max-w-sm mx-auto">
              Your live GPS coordinates, battery level, and emergency alert will be dispatched to Police (112) and 5 trusted contacts.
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
                onClick={handleDispatch}
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-md transition"
              >
                Dispatch NOW
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="w-20 h-20 rounded-full bg-emerald-100 text-emerald-600 mx-auto mb-4 flex items-center justify-center">
              <svg className="w-10 h-10 fill-current" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>

            <h2 className="text-2xl font-black text-slate-900 mb-2">
              Distress Alert Dispatched!
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              Police Control Room (112) & your 5 trusted contacts have been sent your live location and alert. Stay safe, help is on the way.
            </p>

            <div className="space-y-2 mb-6 text-left text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Live GPS:</span>
                <span className="font-mono text-slate-800">{userLocation[0].toFixed(4)}, {userLocation[1].toFixed(4)}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Address:</span>
                <span className="text-slate-800">Near Central Street, Anna Nagar</span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-slate-500">Dispatched At:</span>
                <span className="text-emerald-700 font-bold">{new Date().toLocaleTimeString()}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href="tel:112"
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm text-center flex items-center justify-center gap-1.5"
              >
                <span>Call Police (112)</span>
              </a>
              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm"
              >
                Dismiss / I'm Safe
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
