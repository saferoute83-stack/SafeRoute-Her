import { MessagingInfo } from './PrivacyInfo';
import React, { useLayoutEffect, useState } from 'react';
import { Check, ChevronRight, Monitor, Moon, Sun, X } from 'lucide-react';
import type { ScreenType } from '../types';

const themes = [
  { id: 'default', label: 'Default', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon }
] as const;
type Theme = typeof themes[number]['id'];

function readPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Storage is optional. */ }
}

interface SettingsProps {
  onSaved: () => void;
  dialog: React.RefObject<HTMLDialogElement | null>;
  currentScreen: ScreenType;
  onNavigate: (screen: ScreenType) => void;
}

export function SettingsDialog({ onSaved, dialog, currentScreen, onNavigate }: SettingsProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    const value = readPreference('safeher_theme');
    return value === 'light' || value === 'dark' ? value : 'default';
  });
  const [motion, setMotion] = useState(() => readPreference('safeher_route_motion') !== 'off');

  useLayoutEffect(() => { dialog.current?.close(); }, [currentScreen, dialog]);
  useLayoutEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'default' ? (system.matches ? 'dark' : 'light') : theme;
    };
    apply();
    savePreference('safeher_theme', theme);
    if (theme !== 'default') return;
    system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [theme]);
  useLayoutEffect(() => {
    const value = motion ? 'on' : 'off';
    document.documentElement.dataset.routeMotion = value;
    savePreference('safeher_route_motion', value);
  }, [motion]);

  return (
    <dialog ref={dialog} aria-labelledby="settings-title"
      className="m-auto max-h-[90dvh] w-[456px] max-w-[94vw] rounded-3xl bg-white p-5 text-slate-800 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="settings-title" className="text-xl font-bold tracking-tight text-slate-950">Settings</h2>
        <button type="button" aria-label="Close settings" onClick={() => dialog.current?.close()}
          className="grid h-10 w-10 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100">
          <X size={19} />
        </button>
      </div>
      <fieldset aria-describedby="theme-hint">
        <legend className="text-sm font-semibold">Theme</legend>
        <div className="my-2.5 grid grid-cols-3 gap-2">
          {themes.map(({ id, label, icon: Icon }) => (
            <label className="theme-choice" key={id}>
              <input type="radio" name="theme" className="sr-only" value={id}
                checked={theme === id} onChange={() => setTheme(id)} />
              <Icon size={22} aria-hidden="true" />
              {label}
              {theme === id && <Check size={15} className="absolute right-2 top-2" aria-hidden="true" />}
            </label>
          ))}
        </div>
        <p id="theme-hint" className="text-xs leading-relaxed text-slate-600">Default follows your device’s light or dark theme.</p>
      </fieldset>
      <div className="my-5 border-y border-slate-200 py-4">
        <label className="flex min-h-8 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
          Route animations
          <input className="motion-switch" type="checkbox" checked={motion} aria-describedby="motion-hint"
            onChange={event => setMotion(event.target.checked)} />
        </label>
        <p id="motion-hint" className="mt-1 text-xs leading-relaxed text-slate-600">
          Gently animate route cards and map lines. Your device’s reduced motion setting takes priority.
        </p>
      </div>
      <button type="button" onClick={() => { dialog.current?.close(); onSaved(); }}
        className="mb-3 flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold hover:underline">
        Saved places, history &amp; reminders <ChevronRight size={17} aria-hidden="true" />
      </button>
      <section className="rounded-2xl bg-emerald-50 px-4 py-3.5 text-emerald-900">
        <h3 className="text-sm font-semibold">SOS messages</h3>
        <div className="mt-1 text-xs leading-relaxed"><MessagingInfo /></div>
        <button type="button" onClick={() => { dialog.current?.close(); onNavigate('contacts'); }}
          className="mt-2 flex w-full items-center justify-between py-1.5 text-left text-sm font-semibold hover:underline">
          Manage trusted contacts <ChevronRight size={17} aria-hidden="true" />
        </button>
      </section>
    </dialog>
  );
}
