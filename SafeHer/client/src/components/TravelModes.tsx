import { Car, Footprints } from 'lucide-react';
import type { TravelMode } from '../types';

function Motorbike() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
      strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="16" r="3.4" />
      <circle cx="19" cy="16" r="3.4" />
      <path d="M19 16 14.6 5.5H12M16 9h-4l-2 2-3-1H3M7 10l3 6h2l4-6" />
    </svg>
  );
}

export const travelModes = {
  driving: { label: 'Car', title: 'Driving', icon: Car },
  two_wheeler: { label: 'Two-wheeler', title: 'Two-wheeler', icon: Motorbike },
  walking: { label: 'Walk', title: 'Walking', icon: Footprints }
};

interface Props {
  value: TravelMode;
  onChange: (mode: TravelMode) => void;
  disabled?: boolean;
}

export function TravelModes({ value, onChange, disabled }: Props) {
  return (
    <fieldset className="travel-modes" disabled={disabled}>
      <legend className="sr-only">Travel mode</legend>
      {(Object.keys(travelModes) as TravelMode[]).map(mode => {
        const { label, icon: Icon } = travelModes[mode];
        return (
          <label key={mode}>
            <input type="radio" className="sr-only" name="travel-mode" value={mode}
              checked={value === mode} onChange={() => onChange(mode)} />
            <span><Icon size={19} aria-hidden="true" />{label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
