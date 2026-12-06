import React from 'react';
import { ArrowRight, BookOpen, Compass, RotateCcw, Sparkles, Zap } from 'lucide-react';
import type { RecommendationItem } from '../../types';
import { PrimaryButton, SecondaryButton } from './Buttons';
import { MasteryBadge } from './MasteryBadge';

interface RecommendationCardProps {
  recommendation: RecommendationItem;
  onStudy: (conceptId: string) => void;
  onPractice: (conceptId: string) => void;
}

const actionMeta: Record<
  RecommendationItem['action_type'],
  { label: string; tone: string; icon: React.ReactNode }
> = {
  review_prerequisite: {
    label: 'Review Prerequisite',
    tone: 'bg-[var(--pn-peach)] border-[#E5A13B]/30',
    icon: <RotateCcw className="w-4 h-4 text-[#C27803] dark:text-[#FBBF24]" />,
  },
  review_concept: {
    label: 'Start Here',
    tone: 'bg-[var(--pn-sky)] border-[#3B82F6]/25',
    icon: <Compass className="w-4 h-4 text-[#3B82F6] dark:text-[#7CAEFF]" />,
  },
  practice_more: {
    label: 'Practice More',
    tone: 'bg-[var(--pn-lavender)] border-[#7C3AED]/20',
    icon: <Zap className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />,
  },
  advance_next: {
    label: 'Advance',
    tone: 'bg-[var(--pn-mint)] border-[#16A36A]/25',
    icon: <Sparkles className="w-4 h-4 text-[#16A36A] dark:text-[#4ADE80]" />,
  },
};

export const RecommendationCard: React.FC<RecommendationCardProps> = ({
  recommendation,
  onStudy,
  onPractice,
}) => {
  const meta = actionMeta[recommendation.action_type] || actionMeta.review_concept;
  const studyTarget = recommendation.prerequisite_concept_id || recommendation.concept_id;

  return (
    <div className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-5 sm:p-6 shadow-[var(--pn-shadow-sm)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${meta.tone} text-[var(--pn-navy)] dark:text-[var(--pn-text)]`}>
          {meta.icon}
          <span>{meta.label}</span>
        </span>
        <MasteryBadge status={recommendation.status} />
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[var(--pn-text-secondary)]">
          Concept: <span className="text-[var(--pn-navy)] dark:text-[var(--pn-text)] font-semibold">{recommendation.concept_name}</span>
        </div>
        <h3 className="text-lg font-bold text-[var(--pn-navy)] dark:text-[var(--pn-text)] leading-snug">
          {recommendation.title}
        </h3>
        <p className="text-sm text-[var(--pn-text-secondary)] leading-relaxed">
          {recommendation.recommendation}
        </p>
        {recommendation.reason && (
          <div className="pt-1 text-xs text-[var(--pn-text-secondary)] bg-[var(--pn-surface-subtle)] px-3 py-2 rounded-xl border border-[var(--pn-border)]">
            <span className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">Why recommended: </span>
            {recommendation.reason}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {studyTarget && (
          <PrimaryButton
            size="sm"
            onClick={() => onStudy(studyTarget)}
            leftIcon={<BookOpen className="w-3.5 h-3.5" />}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            {recommendation.prerequisite_concept_name
              ? `Review ${recommendation.prerequisite_concept_name}`
              : 'Open Study Guide'}
          </PrimaryButton>
        )}
        {recommendation.concept_id && (
          <SecondaryButton
            size="sm"
            onClick={() => recommendation.concept_id && onPractice(recommendation.concept_id)}
          >
            Practice Questions
          </SecondaryButton>
        )}
      </div>
    </div>
  );
};
