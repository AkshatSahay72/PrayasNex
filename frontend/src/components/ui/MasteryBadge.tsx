import React from 'react';
import type { MasteryStatus } from '../../types';

interface MasteryBadgeProps {
  status: MasteryStatus | string;
  mastery?: number;
  showDot?: boolean;
}

export const MasteryBadge: React.FC<MasteryBadgeProps> = ({
  status,
  mastery,
  showDot = true,
}) => {
  const pct =
    mastery !== undefined
      ? Math.round(mastery > 1 ? mastery : mastery * 100)
      : undefined;

  const config = (() => {
    switch (status) {
      case 'strong':
        return {
          label: 'Mastered',
          bg: 'bg-[#E9F8F0] dark:bg-[#16332A]',
          text: 'text-[#12784E] dark:text-[#4ADE80]',
          border: 'border-[#16A36A]/25',
          dot: 'bg-[#16A36A]',
        };
      case 'needs_practice':
        return {
          label: 'Developing',
          bg: 'bg-[#EAF3FF] dark:bg-[#1E3252]',
          text: 'text-[#1D4ED8] dark:text-[#7CAEFF]',
          border: 'border-[#3B82F6]/25',
          dot: 'bg-[#3B82F6]',
        };
      case 'weak':
        return {
          label: 'Needs Attention',
          bg: 'bg-[#FFF0E6] dark:bg-[#38261E]',
          text: 'text-[#B45309] dark:text-[#FBBF24]',
          border: 'border-[#E5A13B]/35',
          dot: 'bg-[#E5A13B]',
        };
      default:
        return {
          label: 'Not Attempted',
          bg: 'bg-[var(--pn-surface-subtle)]',
          text: 'text-[var(--pn-text-secondary)]',
          border: 'border-[var(--pn-border)]',
          dot: 'bg-[#94A3B8]',
        };
    }
  })();

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${config.bg} ${config.text} ${config.border} tabular-nums`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`} aria-hidden="true" />}
      <span>{config.label}</span>
      {pct !== undefined && status !== 'not_started' && <span>· {pct}%</span>}
    </span>
  );
};

export const ConceptStatus: React.FC<{
  status: MasteryStatus | string;
  mastery?: number;
}> = ({ status, mastery }) => {
  return <MasteryBadge status={status} mastery={mastery} />;
};
