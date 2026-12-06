import React from 'react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import type { BadgeItem } from '../../types';

interface AchievementCardProps {
  badge: BadgeItem;
  highlight?: boolean;
}

export const AchievementCard: React.FC<AchievementCardProps> = ({
  badge,
  highlight = false,
}) => (
  <div
    className={`rounded-2xl border p-5 transition-all duration-200 flex items-start gap-4 ${
      badge.unlocked
        ? 'bg-[var(--pn-surface)] border-[#16A36A]/30 shadow-[var(--pn-shadow-sm)] hover:-translate-y-0.5 hover:shadow-[var(--pn-shadow-md)]'
        : 'bg-[var(--pn-surface-subtle)]/60 border-[var(--pn-border)] opacity-75'
    } ${highlight && badge.unlocked ? 'ring-2 ring-[#16A36A]/25' : ''}`}
  >
    <div
      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
        badge.unlocked
          ? 'bg-[var(--pn-mint)] text-[#16A36A] dark:text-[#4ADE80]'
          : 'bg-[var(--pn-surface)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
      }`}
    >
      {badge.unlocked ? <Award className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
    </div>

    <div className="flex-1 min-w-0 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
          {badge.name}
        </h4>
        {badge.unlocked ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A36A] dark:text-[#4ADE80] shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" /> Unlocked
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[var(--pn-text-secondary)] shrink-0">
            Locked
          </span>
        )}
      </div>
      <p className="text-xs text-[var(--pn-text-secondary)] leading-relaxed">{badge.description}</p>
    </div>
  </div>
);
