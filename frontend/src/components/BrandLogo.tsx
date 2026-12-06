import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', showTagline = false }) => {
  const iconBox =
    size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-10 h-10 rounded-xl' : 'w-8 h-8 rounded-xl';
  const textClass =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} bg-[#243B53] dark:bg-[#3B82F6] text-white flex items-center justify-center shadow-[var(--pn-shadow-sm)] shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v16H4.5A2.5 2.5 0 0 0 2 21.5v-16Z" />
          <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v16h6.5a2.5 2.5 0 0 1 2.5 2.5v-16Z" />
          <circle cx="17.5" cy="8.5" r="1.1" className="fill-[#7CAEFF] stroke-none" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`font-heading font-bold tracking-tight text-[var(--pn-navy)] dark:text-[#F1F5F9] ${textClass}`}>
          Prayas<span className="text-[#3B82F6] dark:text-[#7CAEFF]">Nex</span>
        </span>
        {showTagline && (
          <div className="text-[11px] text-[var(--pn-text-secondary)] font-medium">
            Adaptive Academic Workspace
          </div>
        )}
      </div>
    </div>
  );
};
