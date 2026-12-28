import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Origin } from '../useDeviceLocation';

export function OfflineNotice() {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    update();
    return () => {
      window.removeEventListener('offline', update);
      window.removeEventListener('online', update);
    };
  }, []);
  return offline ? (
    <div role="alert" className="offline-notice flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-xs font-semibold">
      <WifiOff size={16} className="shrink-0" aria-hidden="true" />
      <span>You’re offline. Reconnect for routes, saves and live sharing.</span>
      <a href="tel:112" className="inline-flex min-h-11 items-center whitespace-nowrap underline">Call 112 in India</a>
    </div>
  ) : null;
}

export function GpsStatus({ origin }: { origin: Origin | null }) {
  if (origin?.source !== 'device') return null;
  const time = origin.timestamp ? new Date(origin.timestamp) : null;
  return <span className="inline-flex flex-wrap gap-x-1 tabular-nums">
    <span>{origin.accuracy && origin.accuracy > 0 ? 'GPS ±' + Math.ceil(origin.accuracy) + ' m' : 'GPS accuracy unknown'}</span>
    {origin.accuracy && origin.accuracy > 45 ? <span>· Approximate location</span> : null}
    {time && Number.isFinite(time.valueOf()) && (
      <span>· Updated <time dateTime={time.toISOString()}>{time.toLocaleTimeString()}</time></span>
    )}
  </span>;
}

export function FacilitySkeleton({ compact = false }: { compact?: boolean }) {
  return <div role="status">
    <span className="sr-only">Finding nearby support…</span>
    <div aria-hidden="true" className={compact ? 'grid grid-cols-4 gap-1.5' : 'space-y-3'}>
      {Array.from({length: compact ? 4 : 3}, (_, i) => (
        <div key={i} className={'flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 ' + (compact ? 'flex-col' : '')}>
          <span className="loading-fill h-8 w-8 shrink-0 rounded-full" />
          <div className={compact ? 'w-full space-y-1.5' : 'flex-1 space-y-2'}>
            <div className="loading-fill h-2.5 w-3/4 rounded-full" />
            <div className="loading-fill h-2 w-1/2 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  </div>;
}
