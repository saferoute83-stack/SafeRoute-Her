import React from 'react';

interface LogoProps {
  // Height of the shield mark in px (the wordmark scales with it).
  size?: number;
  // Show the "SafeHer Route" wordmark next to the mark.
  withWordmark?: boolean;
  // Show the small tagline under the wordmark.
  withTagline?: boolean;
  className?: string;
  onClick?: () => void;
}

// SafeHer Route brand mark: a forest-green shield with a winding road and a
// woman silhouette — the canonical logo used across the mobile app and website.
export const Logo: React.FC<LogoProps> = ({
  size = 36,
  withWordmark = true,
  withTagline = false,
  className = '',
  onClick
}) => {
  return (
    <div
      className={`flex items-center gap-2.5 select-none ${onClick ? 'cursor-pointer group' : ''} ${className}`}
      onClick={onClick}
      data-purpose="site-logo"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={onClick ? 'transition-transform group-hover:scale-105' : ''}
        aria-hidden="true"
      >
        {/* Shield */}
        <path
          d="M24 3.5l15 5.2v10.9C39 31 31.4 39.3 24 44.5 16.6 39.3 9 31 9 19.6V8.7L24 3.5z"
          fill="#15803d"
        />
        <path
          d="M24 6.2l12.4 4.3v9.1C36.4 29.4 30.1 36.6 24 41.3 17.9 36.6 11.6 29.4 11.6 19.6v-9.1L24 6.2z"
          fill="#166534"
        />
        {/* Winding road */}
        <path
          d="M20 37c-1.2-5 2.2-7.2 3.2-10.5 1.1-3.6-1.8-5.2-.6-8.6.8-2.3 3-3.1 4.2-4.9"
          stroke="#ecfdf5"
          strokeWidth="3.4"
          strokeLinecap="round"
          fill="none"
          strokeDasharray="0.1 5.2"
          opacity="0.9"
        />
        <path
          d="M20 37c-1.2-5 2.2-7.2 3.2-10.5 1.1-3.6-1.8-5.2-.6-8.6.8-2.3 3-3.1 4.2-4.9"
          stroke="#bbf7d0"
          strokeWidth="5.4"
          strokeLinecap="round"
          fill="none"
          opacity="0.28"
        />
        {/* Location pin accent */}
        <circle cx="30.5" cy="14.5" r="3.1" fill="#ef4444" />
        <circle cx="30.5" cy="14.5" r="1.1" fill="#fff" />
      </svg>

      {withWordmark && (
        <div className="leading-none">
          <div className="text-[1.05rem] sm:text-xl font-extrabold tracking-tight text-slate-900">
            SafeHer <span className="text-brand-700">Route</span>
          </div>
          {withTagline && (
            <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 mt-0.5">
              Safer Journeys. Smarter Choices.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Logo;
