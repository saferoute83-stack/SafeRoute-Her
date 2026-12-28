import { ActionFeedback } from './ActionFeedback';
import { useState, type ReactNode } from 'react';
import { ArrowUp, Bookmark, Trash2, X } from 'lucide-react';
import { FormDialog } from './FormDialog';
import { api } from '../services/api';
import { travelModes } from './TravelModes';
import type { Personalization, SavedPlace, TravelMode, TrustedContact } from '../types';

const store = api.personalization;
export type Trip = { origin: SavedPlace; destination: SavedPlace; mode: TravelMode };
type Task = () => Promise<unknown>;
const nameOf = (place: SavedPlace) => place.label || place.address || 'Map pin';
const hasPoint = (p: SavedPlace) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

export default function SavedTrips({ data, trip, refresh, onClose, plan, contacts }: {
  data?: Personalization;
  trip?: Trip;
  refresh: () => Promise<boolean>;
  onClose: () => void;
  plan: (destination: SavedPlace, origin?: SavedPlace, mode?: string) => void;
  contacts: TrustedContact[];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState<{action: Task | null; message: string} | null>(null);
  async function run(action: Task | null, message = '') {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action) await action();
      // If the write succeeded, retry just the read to avoid duplicating the trip.
      if (!await refresh()) {
        setError('Your change was saved, but we couldn’t refresh the list.');
        setRetry({action: null, message});
      } else {
        setNotice(message);
        setRetry(null);
      }
    } catch {
      setError('Couldn’t confirm this change. Check your connection and try again.');
      setRetry({action, message});
    }
    finally { setBusy(false); }
  }
  function row(id: string, label: string, to: SavedPlace, remove?: Task, from?: SavedPlace, mode?: string, extra?: string) {
    return (
      <li key={id} className="flex items-center gap-2 border-b border-slate-100">
        <button type="button" className="min-h-11 min-w-0 flex-1 break-words py-2 text-left font-semibold text-brand-800 hover:underline"
          disabled={!hasPoint(to)} onClick={() => plan(to, from, mode)}>
          {label}
          {(from || extra) && <span className="block text-xs font-normal text-slate-600">{extra || nameOf(from!) + ' → ' + nameOf(to)}</span>}
        </button>
        {remove && <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-brand-50"
          aria-label={'Remove ' + label} onClick={() => { if (window.confirm('Remove ' + label + '?')) void run(remove, 'Removed.'); }}>
          <Trash2 aria-hidden="true" size={17} />
        </button>}
      </li>
    );
  }
  function group(title: string, rows: ReactNode[], clear?: Task) {
    if (!rows.length) return null;
    return <section className="mt-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-900">{title}</h3>
        {clear && <button type="button" className="min-h-11 px-2 text-xs text-red-700 underline"
          onClick={() => { if (window.confirm('Clear ' + title.toLowerCase() + '?')) void run(clear, 'Cleared.'); }}>Clear all</button>}
      </div>
      <ul>{rows}</ul>
    </section>;
  }
  function option(label: string, enabled: boolean, update: (value: boolean) => Promise<unknown>, clears?: string) {
    return <label className="flex min-h-11 items-center justify-between gap-3">
      {label}
      <input className="motion-switch" type="checkbox" checked={enabled}
        onChange={e => {
          const value = e.target.checked;
          if (!value && clears && !window.confirm('Turning this off also clears ' + clears + '. Continue?')) return;
          void run(() => update(value), 'Preference saved.');
        }} />
    </label>;
  }
  const prefs = data?.preferences;
  const places = data && (['home','work'] as const).flatMap(kind => {
    const p = data.places[kind];
    return p ? [row(kind, kind === 'work' ? 'Work' : 'Home', p, () => store.deletePlace(kind), undefined, undefined, nameOf(p))] : [];
  });
  return (
    <FormDialog titleId="trips-title" onClose={onClose}>
      <div className="flex max-h-[92dvh] flex-col rounded-2xl bg-white p-5 text-sm text-slate-700">
        <div className="shrink-0 flex items-center justify-between gap-2">
          <Bookmark size={20} className="text-brand-800" aria-hidden="true" />
          <h2 className="flex-1 text-lg font-bold text-slate-950" id="trips-title">{trip ? 'Save this trip' : 'My routes & places'}</h2>
          <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-brand-50" onClick={onClose} aria-label="Close saved trips"><X size={20} /></button>
        </div>
        <div data-dialog-body className="min-h-0 overflow-y-auto overscroll-contain -mx-5 px-5">
          {error && retry && <ActionFeedback kind="error">
            <p>{error}</p>
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => run(retry.action, retry.message)}>
              {retry.action ? 'Retry save' : 'Refresh list'}
            </button>
          </ActionFeedback>}
          {busy ? <ActionFeedback kind="pending">Updating…</ActionFeedback>
            : notice && <ActionFeedback kind="success">{notice}</ActionFeedback>}
          {data && prefs ? <fieldset disabled={busy} className="min-w-0">
            {trip && <div className="my-3 space-y-2 rounded-xl bg-brand-50 p-3">
              <p className="break-words font-semibold text-slate-950">{nameOf(trip.origin)} → {nameOf(trip.destination)}</p>
              <p className="text-xs">Saved routes store both endpoints and travel mode. Directions are recalculated each time.</p>
              <div className="grid grid-cols-2 gap-2">
                <button className="rounded-xl bg-brand-700 p-3 font-semibold text-white" type="button" onClick={() => {
                  const requestId = crypto.randomUUID();
                  void run(() => store.addRoute({...trip,label:nameOf(trip.destination)}, requestId), 'Route saved.');
                }}>Save route</button>
                <button className="rounded-xl border border-slate-300 bg-white p-3 font-semibold text-brand-800" type="button"
                  onClick={() => {
                    const requestId = crypto.randomUUID();
                    void run(() => store.addFavorite(trip.destination, requestId), 'Favourite added.');
                  }}>Add favourite</button>
                {(['home','work'] as const).map(kind => <button key={kind} type="button" className="min-h-11 font-semibold text-brand-800 underline"
                  onClick={() => {
                    if (data.places[kind] && !window.confirm('Replace your saved ' + kind + ' address?')) return;
                    void run(() => store.setPlace(kind, trip.destination), 'Destination saved.');
                  }}>Set as {kind}</button>)}
              </div>
            </div>}
            {!trip && <p>Choose a saved route to plan it again. Select a place to start from your current map position.</p>}
            {!trip && !places.length && !data.savedRoutes.length && !data.favoritePlaces.length &&
              <p className="mt-3 rounded-xl bg-brand-50 p-3">Find a route and choose Save route or place to add your first trip.</p>}
            {group('Places', [...places,...data.favoritePlaces.map(p => row(p.id, nameOf(p), p, () => store.deleteFavorite(p.id)))])}
            {group('Saved routes', data.savedRoutes.map(r => row(r.id, (r.label || nameOf(r.destination)) + ' · ' + (travelModes[r.mode]?.title || r.mode), r.destination, () => store.deleteRoute(r.id), r.origin, r.mode)))}
            {group('Recent searches', data.recentSearches.map(p => row(p.query, p.query, {label:p.query,address:'',lat:p.lat,lng:p.lng})),store.clearSearches)}
            {group('Journey history', data.journeyHistory.map(j => row(j.id, nameOf(j.destination) + (j.ended_at ? ' · ' + new Date(j.ended_at).toLocaleDateString() : ''), j.destination, () => store.deleteJourney(j.id), j.origin, j.mode)),store.clearJourneys)}
            <section className="mt-4 border-t border-slate-200 pt-4">
              <h3 className="font-bold text-slate-950">History & reminders</h3>
              <p className="mt-1 text-xs text-slate-600">Turning off a history option clears those entries. Saved routes and favourites stay in your account.</p>
              {option('Save recent searches',prefs.privacy.saveRecentSearches,v=>store.updatePrivacy({saveRecentSearches:v}),'recent searches')}
              {option('Save completed journeys',prefs.privacy.saveJourneyHistory,v=>store.updatePrivacy({saveJourneyHistory:v}),'journey history')}
              {option('Check-in reminders while sharing',prefs.notifications.checkInReminders,v=>store.updateNotifications({checkInReminders:v}))}
              {option('Announcement pop-ups',prefs.notifications.announcements,v=>store.updateNotifications({announcements:v}))}
            </section>
            {contacts.length > 1 && <section className="mt-3 border-t border-slate-200 pt-4">
              <h3 className="font-bold text-slate-950">SOS contact order</h3>
              <p className="text-xs text-slate-600">Choose who appears first when you share. You still control sending.</p>
              <ol>{contacts.map((c,i) => <li key={c.id} className="flex min-h-11 items-center gap-2">
                <span className="min-w-0 flex-1 break-words">{i+1}. {c.name}</span>
                {i>0 && <button aria-label={'Move ' + c.name + ' up'} type="button" className="grid h-11 w-11 place-items-center"
                  onClick={() => {
                    const order = contacts.map(x=>String(x.id));
                    [order[i-1],order[i]]=[order[i],order[i-1]];
                    void run(()=>store.updateEmergencyContacts({priorityOrder:order}), 'Contact order saved.');
                  }}><ArrowUp size={18} /></button>}
              </li>)}</ol>
            </section>}
          </fieldset> : <p>Couldn’t load saved trips. <button type="button" className="min-h-11 px-2 text-brand-800 underline" onClick={refresh}>Retry</button></p>}
        </div>
      </div>
    </FormDialog>
  );
}
