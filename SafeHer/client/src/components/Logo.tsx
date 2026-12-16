import React from 'react';
import shield from '../art/safeher.svg';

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
  const Wrapper = onClick ? 'button' : 'span';
  return (
    <Wrapper
      className={`inline-flex items-center gap-2 select-none text-left ${className}`}
      onClick={onClick}
      aria-label={onClick ? 'SafeHer Route home' : undefined}
      data-purpose="site-logo"
    >
      <img src={shield} width={size} height={size} className="shrink-0 object-contain" alt="" />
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
