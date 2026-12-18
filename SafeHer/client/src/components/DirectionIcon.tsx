import { ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, Flag, RotateCw, Signpost } from 'lucide-react';

// The current API gives us OSRM's instruction text. Ignore road names, which
// can themselves contain words such as “Left” or “Right”.
export function DirectionIcon({ text, size = 22 }: { text: string; size?: number }) {
  const [action] = text.toLowerCase().split(/\s+(?:onto|on|toward|at)\s+/);
  const props = { size, strokeWidth: 2.4, 'aria-hidden': true };
  if (/^arriv/.test(action)) return <Flag {...props} />;
  if (/\b(roundabout|rotary)\b/.test(action)) return <RotateCw {...props} />;
  if (/\bu[ -]?turn\b/.test(action)) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size}
        stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M18 21V9a6 6 0 0 0-12 0v9m-4-4 4 4 4-4" />
      </svg>
    );
  }
  const slight = /\b(slight|keep|fork|merge|ramp)\b/.test(action);
  if (/\bleft\b/.test(action)) return slight ? <ArrowUpLeft {...props} /> : <CornerUpLeft {...props} />;
  if (/\bright\b/.test(action)) return slight ? <ArrowUpRight {...props} /> : <CornerUpRight {...props} />;
  if (/\bstraight\b/.test(action) || /^(depart|continue|proceed)\b/.test(action)) return <ArrowUp {...props} />;
  return <Signpost {...props} />;
}
