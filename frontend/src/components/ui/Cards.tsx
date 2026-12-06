import React from 'react';

type CardTone = 'white' | 'cream' | 'sky' | 'lavender' | 'mint' | 'peach';

const toneClasses: Record<CardTone, string> = {
  white: 'bg-[var(--pn-surface)]',
  cream: 'bg-[var(--pn-cream)]',
  sky: 'bg-[var(--pn-sky)]',
  lavender: 'bg-[var(--pn-lavender)]',
  mint: 'bg-[var(--pn-mint)]',
  peach: 'bg-[var(--pn-peach)]',
};

interface DashboardCardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  tone?: CardTone;
  hoverable?: boolean;
  className?: string;
  padding?: 'sm' | 'md' | 'lg' | 'none';
}

export const DashboardCard: React.FC<DashboardCardProps> = ({
  children,
  title,
  subtitle,
  action,
  tone = 'white',
  hoverable = false,
  className = '',
  padding = 'md',
}) => {
  const padClass =
    padding === 'none' ? '' : padding === 'sm' ? 'p-4' : padding === 'lg' ? 'p-6 sm:p-7' : 'p-5 sm:p-6';

  return (
    <section
      className={`rounded-2xl border border-[var(--pn-border)] ${toneClasses[tone]} shadow-[var(--pn-shadow-sm)] ${
        hoverable ? 'hover:-translate-y-0.5 hover:shadow-[var(--pn-shadow-md)] transition-all duration-200' : ''
      } ${padClass} ${className}`}
    >
      {(title || subtitle || action) && (
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            {title && (
              <h3 className="text-base font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--pn-text-secondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
};

interface MetricCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon: React.ReactNode;
  tone?: CardTone;
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  helper,
  icon,
  tone = 'white',
  onClick,
}) => {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-2xl border border-[var(--pn-border)] ${toneClasses[tone]} p-4 sm:p-5 shadow-[var(--pn-shadow-sm)] hover:-translate-y-0.5 hover:shadow-[var(--pn-shadow-md)] transition-all duration-200 flex items-start justify-between gap-3`}
    >
      <div className="space-y-1 min-w-0">
        <div className="text-xs font-medium text-[var(--pn-text-secondary)] truncate">{label}</div>
        <div className="text-2xl font-bold font-heading text-[var(--pn-navy)] dark:text-[var(--pn-text)] tabular-nums tracking-tight">
          {value}
        </div>
        {helper && (
          <div className="text-[11px] text-[var(--pn-text-secondary)] truncate">{helper}</div>
        )}
      </div>
      <div className="w-10 h-10 rounded-xl bg-[var(--pn-surface)] dark:bg-[var(--pn-surface-elevated)] border border-[var(--pn-border)] flex items-center justify-center text-[#3B82F6] dark:text-[#7CAEFF] shrink-0 shadow-[var(--pn-shadow-sm)]">
        {icon}
      </div>
    </Wrapper>
  );
};

interface ProgressCardProps {
  title: string;
  subtitle?: string;
  percent: number;
  barColor?: 'blue' | 'green' | 'amber' | 'red';
  rightLabel?: string;
  footer?: React.ReactNode;
}

export const ProgressCard: React.FC<ProgressCardProps> = ({
  title,
  subtitle,
  percent,
  barColor = 'blue',
  rightLabel,
  footer,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const colorMap = {
    blue: 'bg-[#3B82F6]',
    green: 'bg-[#16A36A]',
    amber: 'bg-[#E5A13B]',
    red: 'bg-[#E45D5D]',
  };

  return (
    <div className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-4 sm:p-5 shadow-[var(--pn-shadow-sm)] space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-xs text-[var(--pn-text-secondary)] mt-0.5 truncate">{subtitle}</div>
          )}
        </div>
        <span className="text-xs font-semibold tabular-nums text-[var(--pn-navy)] dark:text-[var(--pn-text)] shrink-0">
          {rightLabel ?? `${clamped}%`}
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-[var(--pn-surface-subtle)] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${colorMap[barColor]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {footer && <div className="text-xs text-[var(--pn-text-secondary)]">{footer}</div>}
    </div>
  );
};

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
}) => (
  <DashboardCard title={title} subtitle={subtitle} action={action} className={className}>
    {children}
  </DashboardCard>
);
