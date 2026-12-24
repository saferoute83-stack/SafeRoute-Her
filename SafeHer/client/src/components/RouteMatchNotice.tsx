import React, { useEffect, useState } from 'react';
import { Merge, X } from 'lucide-react';

// Do not block mode switching or take focus while a person is planning a trip.
// The matching cards retain the same information after the pop-up goes away.
export function RouteMatchNotice({ message }: { message: string }) {
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!visible) return;
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setVisible(false);
    }
    const timer = paused ? undefined : window.setTimeout(() => setVisible(false), 6000);
    document.addEventListener('keydown', close);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', close);
    };
  }, [visible, paused]);

  if (!visible) return null;
  return (
    <div className="route-match" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <Merge className="shrink-0 text-brand-800" size={21} aria-hidden="true" />
      <span role="status" className="flex-1 text-sm font-semibold">{message}</span>
      <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-emerald-50"
        onClick={() => setVisible(false)} aria-label="Close same route notice">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
