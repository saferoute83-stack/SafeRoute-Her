import React from 'react';
import { Clock3, Compass, Cross, Map, Pill, Route, Shield, ShieldCheck, TrainFront, Zap } from 'lucide-react';
import type { RouteOption } from '../types';
import { routePresentation } from '../routePresentation';

const icons = { support: ShieldCheck, shortest: Route, fastest: Zap, other: Compass };
const facilities = [
  { key: 'police', label: 'Police stations', icon: Shield, color: '#075fae' },
  { key: 'hospitals', label: 'Hospitals', icon: Cross, color: '#df264b' },
  { key: 'pharmacies', label: 'Pharmacies', icon: Pill, color: '#008b55' },
  { key: 'metro', label: 'Metro stations', icon: TrainFront, color: '#7639be' }
] as const;

export function RouteCard({ route, selected, mobile, onSelect }: {
  mobile: boolean;
  route: RouteOption;
  selected: boolean;
  onSelect: () => void;
}) {
  const { name, description, kind, color } = routePresentation(route, mobile);
  const Icon = icons[kind];
  return (
    <article className="trip-card" data-selected={selected} style={{ '--route': color } as React.CSSProperties}>
      <div className="trip-head">
        <span className="trip-symbol"><Icon size={19} aria-hidden="true" strokeWidth={2.4} /></span>
        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="font-bold tracking-tight">{name}</h2>
            {route.data_complete === false && route.facilities_available && <span className="text-xs text-amber-800">Sampled data</span>}
            {kind === 'support' && <span className="trip-badge">Recommended</span>}
          </div>
          <p className="mt-1 text-xs leading-snug text-slate-600">{description}</p>
        </div>
      </div>
      <div className="trip-stats">
        <div><Compass aria-hidden="true" /><span><strong>{route.distance_km.toFixed(1)} km</strong>Distance</span></div>
        <div><Clock3 aria-hidden="true" /><span><strong>{route.duration_min} min</strong>Est. time</span></div>
        <div><ShieldCheck aria-hidden="true" /><span>
          <strong>{route.safety_score == null ? <span aria-label="Unavailable">—</span> : route.safety_score + '/100'}</strong>
          Support
        </span></div>
      </div>
      {route.safety_score != null ? (
        <dl className="trip-counts">
          {facilities.map(({ key, label, icon: FacilityIcon, color: bg }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd><span style={{backgroundColor: bg}}><FacilityIcon size={13} strokeWidth={2.5} aria-hidden="true" /></span>
                {route.facilities_count[key] ?? <b aria-label="Unavailable">—</b>}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="trip-missing my-auto py-4 text-center text-xs text-amber-800">Facility counts unavailable</p>
      )}
      <button type="button" className="trip-button" aria-pressed={selected}
        aria-label={`View on Map · ${name}`} onClick={onSelect}>
        <Map size={17} aria-hidden="true" />View on Map
      </button>
    </article>
  );
}
