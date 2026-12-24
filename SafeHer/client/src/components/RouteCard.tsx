import React from 'react';
import { Clock3, Compass, Cross, Map, Pill, Route, Shield, ShieldCheck, TrainFront, Zap } from 'lucide-react';
import type { RouteOption, RoutePriority } from '../types';
import { priorityPresentation } from '../routePresentation';

const icons = { support: ShieldCheck, shortest: Route, fastest: Zap };
const facilities = [
  { key: 'police', label: 'Police stations', icon: Shield, color: '#075fae' },
  { key: 'hospitals', label: 'Hospitals', icon: Cross, color: '#df264b' },
  { key: 'pharmacies', label: 'Pharmacies', icon: Pill, color: '#008b55' },
  { key: 'metro', label: 'Metro stations', icon: TrainFront, color: '#7639be' }
] as const;

// Tiny route overview drawn from the exact path. No additional tile traffic.
function PathPreview({route}:{route:RouteOption}) {
  const scale = Math.cos(route.coordinates[0][0] * Math.PI/180);
  const line = route.coordinates.map(([lat,lng])=>[lng*scale,-lat]);
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [a,b] of line) { x=Math.min(x,a); y=Math.min(y,b); right=Math.max(right,a); bottom=Math.max(bottom,b); }
  const k = Math.min(120 / Math.max(right-x,1e-7),32 / Math.max(bottom-y,1e-7));
  const points = line.map(([a,b])=>[64+(a-(right+x)/2)*k,20+(b-(y+bottom)/2)*k]);
  return <svg viewBox="0 0 128 40" className="h-10 w-32" aria-hidden="true">
    <polyline fill="none" stroke="var(--route)" strokeWidth="2.5" strokeLinejoin="round"
      points={points.map(([a,b])=>a.toFixed(1)+','+b.toFixed(1)).join(' ')} />
    <circle cx={points[0][0]} cy={points[0][1]} r="3" fill="#008950" />
    <circle cx={points[points.length-1][0]} cy={points[points.length-1][1]} r="3" fill="#dc2626" />
  </svg>;
}

export function RouteCard({ priority, route, selected, shared, pending, single, onSelect }: {
  priority: RoutePriority;
  route?: RouteOption;
  selected: boolean;
  shared?: string;
  pending?: boolean;
  single?: boolean;
  onSelect: () => void;
}) {
  const { name, description, kind, color } = priorityPresentation(priority);
  const Icon = icons[kind];
  const style = { '--route': color } as React.CSSProperties;
  if (!route) {
    return (
      <article className="trip-card trip-unavailable" style={style}>
        <div className="trip-head">
          <span className="trip-symbol"><Icon size={19} aria-hidden="true" /></span>
          <h2 className="font-bold tracking-tight">{name}</h2>
        </div>
        <p className="my-auto text-sm text-slate-600">
          {pending ? 'Checking nearby support…' : single ? 'Only one path is available. There’s no other path to compare for support.'
            : 'There isn’t enough facility data to compare support along these paths.'}
        </p>
        <span className="mt-3 text-xs font-semibold text-slate-600">{pending ? 'Checking' : 'Comparison unavailable'}</span>
      </article>
    );
  }
  return (
    <article className="trip-card" data-selected={selected} style={style}>
      <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-600">
        <span className={shared ? 'text-brand-800' : ''}>{shared || (kind === 'support' ? 'Most Nearby Support' : kind === 'fastest' ? 'Travel time' : 'Distance')}</span>
        <PathPreview route={route} />
      </div>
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
        <div><Compass aria-hidden="true" /><span><strong>{route.distance_km.toFixed(route.distance_km < 10 ? 2 : 1)} km</strong>Distance</span></div>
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
        aria-label={`View on Map · ${name}${shared ? " · " + shared : ""}`} onClick={onSelect}>
        <Map size={17} aria-hidden="true" />View on Map
      </button>
    </article>
  );
}
