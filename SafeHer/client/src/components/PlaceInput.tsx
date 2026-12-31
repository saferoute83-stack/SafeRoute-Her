import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LoaderCircle, MapPin } from 'lucide-react';
import { suggestPlaces, type PlaceSuggestion } from '../services/placeSuggestions';
import type { Point } from '../useDeviceLocation';

interface PlaceInputProps {
  field: 'origin' | 'destination';
  value: string;
  resolved: boolean;
  near?: Point;
  disabled: boolean;
  onChange: (value: string) => void;
  onSelect: (place: PlaceSuggestion) => void;
  onSubmit: () => void;
  children?: React.ReactNode;
}

export function PlaceInput({
  field, value, resolved, near, disabled, onChange, onSelect, onSubmit, children
}: PlaceInputProps) {
  const isStart = field === 'origin';
  const label = isStart ? 'Origin point' : 'Destination address or place';
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [editing, setEditing] = useState(false);
  const [composing, setComposing] = useState(false);
  const [active, setActive] = useState(-1);
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  // Only reuse a successful prefix during this edit. Backspacing or a
  // correction should not resend the same search to a provider.
  const prefixes = useRef(new Map<string, {at:number; rows:PlaceSuggestion[]}>());
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const query = editing && !resolved && !composing && !disabled ? value.trim().replace(/\s+/g, ' ') : '';
  // Coarse bias keeps GPS jitter from continually restarting a search.
  const lat = near?.[0].toFixed(2);
  const lng = near?.[1].toFixed(2);

  useEffect(() => {
    setActive(-1);
    setResults([]);
    setStatus('idle');
    if (!editing || resolved || disabled) prefixes.current.clear();
    if (query.length < 3) return;
    const key = JSON.stringify([lat,lng,query]);
    const hit = prefixes.current.get(key);
    if (hit && performance.now()-hit.at < 30000) {
      setResults(hit.rows);
      setStatus('ready');
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus('loading');
      const timeout = window.setTimeout(() => controller.abort(), 6000);
      try {
        const places = await suggestPlaces(query, lat && lng ? [Number(lat), Number(lng)] : undefined, controller.signal);
        if (controller.signal.aborted) {
          if (!cancelled) setStatus('error');
          return;
        }
        if (places.length && query.length<=120) {
          const cache = prefixes.current;
          cache.delete(key);
          if (cache.size >= 6) cache.delete(cache.keys().next().value!);
          cache.set(key,{at:performance.now(),rows:places});
        }
        setResults(places);
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      } finally {
        window.clearTimeout(timeout);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, lat, lng, editing, resolved, disabled]);

  const open = query.length >= 3 && status !== 'idle';
  const expanded = open && results.length > 0;
  const showHint = open && status !== 'loading' && !results.length;

  // Leave room for the focused field, attribution and fixed navigation even
  // when the software keyboard shrinks the visible part of a phone screen.
  useLayoutEffect(() => {
    if (!expanded) return;
    const viewport = window.visualViewport;
    const fit = () => {
      if (!list.current) return;
      const height = viewport?.height ?? window.innerHeight;
      list.current.style.maxHeight = Math.max(90, Math.min(300, height - 230)) + 'px';
      list.current.parentElement?.scrollIntoView({ block: 'nearest' });
    };
    fit();
    viewport?.addEventListener('resize', fit);
    return () => viewport?.removeEventListener('resize', fit);
  }, [expanded]);

  const choose = (place: PlaceSuggestion) => {
    setEditing(false);
    onSelect(place);
    input.current?.blur();
  };

  const handleKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || composing) return;
    if (event.key === 'Escape') {
      setEditing(false);
    } else if (open && results.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = active < 0 ? (step === 1 ? 0 : results.length - 1) : (active + step + results.length) % results.length;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && results[active]) choose(results[active]);
      else {
        setEditing(false);
        onSubmit();
      }
    }
  };

  return (
    <div className="relative flex items-center gap-3 pl-4 pr-14">
      {open && status === 'loading' ? (
        <span role="status" className="flex w-3 shrink-0 justify-center text-brand-700">
          <LoaderCircle size={16} className="shrink-0 animate-spin" />
          <span className="sr-only">Searching for places…</span>
        </span>
      ) : (
        <span className={`h-3 w-3 shrink-0 rounded-full ring-4 ${isStart ? 'bg-brand-700 ring-brand-50' : 'bg-red-500 ring-red-50'}`} />
      )}
      <div className="flex h-12 min-w-0 flex-1 flex-col justify-center">
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-describedby={showHint ? listId + '-hint' : undefined}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          spellCheck={false}
          title={value}
          className={`w-full min-w-0 text-ellipsis bg-transparent text-base sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none ${showHint ? '' : 'h-full'}`}
          value={value}
          placeholder={isStart ? 'Enter a starting point' : 'Enter a destination'}
          disabled={disabled}
          onFocus={event => { if (resolved) event.target.select(); else setEditing(true); }}
          onBlur={() => setEditing(false)}
          onChange={event => { setEditing(true); onChange(event.target.value); }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          onKeyDown={handleKey}
        />
        {showHint && (
          <span id={listId + '-hint'} role="status" className="truncate text-[11px] text-slate-600">
            {status === 'error' ? 'Suggestions unavailable. Try a full address.' : 'No matching places. Try adding a city.'}
          </span>
        )}
      </div>
      {children}
      {expanded && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 scroll-mb-20 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:scroll-mb-3">
          <span className="sr-only" role="status">{results.length} suggestions. Use the arrow keys to select a place.</span>
          <ul ref={list} id={listId} role="listbox" aria-label={label + ' suggestions'}
            className="custom-scroll divide-y divide-slate-100 overflow-y-auto overscroll-contain">
            {results.map((place, i) => (
              <li key={i} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(place)}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 ${i === active ? 'bg-brand-50' : ''}`}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                  <MapPin size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{place.name}</span>
                  {place.detail && <span className="block truncate text-xs text-slate-500">{place.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="border-t border-slate-100 px-3 py-1.5 text-right text-[11px] text-slate-500">Photon · © OpenStreetMap contributors</p>
        </div>
      )}
    </div>
  );
}
