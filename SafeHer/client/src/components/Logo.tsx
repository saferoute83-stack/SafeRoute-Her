import React from 'react';

interface LogoProps {
  size?: number;
  withWordmark?: boolean;
  withTagline?: boolean;
  className?: string;
  onClick?: () => void;
}

export const Logo: React.FC<LogoProps> = ({
  size = 36, withWordmark = true, withTagline = false, className = '', onClick
}) => {
  const id = React.useId();
  const Wrapper = onClick ? 'button' : 'span';
  return (
    <Wrapper
      className={`inline-flex items-center gap-2 select-none text-left ${className}`}
      onClick={onClick}
      aria-label={onClick ? 'SafeHer Route home' : undefined}
      data-purpose="site-logo"
    >
      <svg width={size} height={size} viewBox="0 0 108 114" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#00b749" />
            <stop offset="1" stopColor="#005923" />
          </linearGradient>
        </defs>
        <path d="M54 1Q30 18 2 20v18q0 47 52 75 52-28 52-75V20Q78 18 54 1" fill={`url(#${id})`} />
        <path d="M54 1Q78 18 106 20v18q0 47-52 75" fill="#00491d" />
        <path d="M54 11Q32 26 10 27v11q0 43 44 66 44-23 44-66V27Q76 26 54 11Z" fill="#003f1a" stroke="white" strokeWidth="1.4" />
        <path d="M11 28Q32 26 54 12v53L30 80Q11 62 11 38Z" fill="#00682d" />
        {/* Traveller in profile and a road converging on the horizon. */}
        <path fill="white" d="M20 72q9-4 12-12l-5-2 3-2q-7-4-2-15c2-7 6-10 12-10 5 0 10 4 10 9l-1 3 4 6-3 1v2l-1 1c0 5-2 6-8 5l-1 9-13 12Z" />
        <path fill="white" d="M30 83Q69 56 78 25l3 1Q77 66 54 103Q40 95 30 83Z" />
        <path d="M79 28Q69 62 42 93" stroke="#003f1a" strokeWidth="2" strokeDasharray="6 4" />
      </svg>
      {withWordmark && (
        <span className="leading-none">
          <span className="whitespace-nowrap text-[1.05rem] sm:text-xl font-extrabold tracking-tight text-slate-950">
            SafeHer <span className="text-brand-700">Route</span>
          </span>
          {withTagline && <span className="block mt-1 text-xs text-slate-600">Safer Journeys. Smarter Choices.</span>}
        </span>
      )}
    </Wrapper>
  );
};

export default Logo;
