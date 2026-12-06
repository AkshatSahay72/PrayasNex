import React from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  bookAccent?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  icon,
  bookAccent = true,
}) => (
  <div className="rounded-2xl border border-dashed border-[var(--pn-border)] bg-[var(--pn-cream)] dark:bg-[var(--pn-surface)] p-8 sm:p-10 text-center flex flex-col items-center justify-center space-y-4">
    {bookAccent ? (
      <div className="w-16 h-16 rounded-2xl bg-[var(--pn-sky)] border border-[#3B82F6]/15 flex items-center justify-center text-[#243B53] dark:text-[#7CAEFF] shadow-[var(--pn-shadow-sm)]">
        {icon ?? (
          <svg viewBox="0 0 32 32" className="w-8 h-8 fill-none stroke-current" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7.5A3.5 3.5 0 0 1 7.5 4H15v21H7.5A3.5 3.5 0 0 0 4 28.5v-21Z" />
            <path d="M28 7.5A3.5 3.5 0 0 0 24.5 4H17v21h7.5a3.5 3.5 0 0 1 3.5 3.5v-21Z" />
            <path d="M8 10h4M8 14h4M20 10h4M20 14h3" opacity={0.6} />
          </svg>
        )}
      </div>
    ) : icon ? (
      <div className="w-12 h-12 rounded-2xl bg-[var(--pn-surface-subtle)] flex items-center justify-center text-[var(--pn-text-secondary)]">
        {icon}
      </div>
    ) : null}
    <div className="space-y-1.5 max-w-md">
      <h4 className="text-base font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">{title}</h4>
      <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">{description}</p>
    </div>
    {action && <div className="pt-1">{action}</div>}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number; cards?: number }> = ({
  rows = 3,
  cards = 4,
}) => (
  <div className="space-y-6 animate-pulse">
    <div className="space-y-2">
      <div className="h-4 w-28 rounded-lg bg-[var(--pn-surface-subtle)]" />
      <div className="h-8 w-64 rounded-xl bg-[var(--pn-surface-subtle)]" />
    </div>
    {cards > 0 && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)]" />
        ))}
      </div>
    )}
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-20 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)]" />
      ))}
    </div>
  </div>
);
