import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { AssessmentSubmissionResult } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { RecommendationCard } from '../components/ui/RecommendationCard';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';

interface ResultsPageProps {
  result: AssessmentSubmissionResult;
  onRetake: (conceptId: string) => void;
  onReadNote: (conceptId: string) => void;
  onReturnDashboard: () => void;
}

export const ResultsPage: React.FC<ResultsPageProps> = ({
  result,
  onRetake,
  onReadNote,
  onReturnDashboard,
}) => {
  const rec = result.recommendation;
  const isPassing = result.score_percentage >= 70;

  return (
    <div className="max-w-3xl mx-auto space-y-7 py-2">
      {/* Score Summary Card */}
      <DashboardCard tone={isPassing ? 'mint' : 'peach'} padding="lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--pn-text-secondary)]">
                Diagnostic Results
              </span>
              <MasteryBadge status={result.status} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              {result.concept_name}
            </h1>
            <p className="text-xs text-[var(--pn-text-secondary)]">
              Mastery updated via Bayesian Knowledge Tracing. Incorrect items were saved to your Mistake Bank.
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] px-5 py-4 text-center shrink-0 tabular-nums shadow-[var(--pn-shadow-sm)]">
            <div className="text-3xl font-extrabold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
              {result.score_percentage}%
            </div>
            <div className="text-xs text-[var(--pn-text-secondary)] mt-0.5">
              {result.correct_answers} / {result.total_questions} correct
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-5 mt-5 border-t border-[var(--pn-border)]">
          <PrimaryButton
            size="sm"
            onClick={() => onReadNote(rec?.prerequisite_concept_id || result.concept_id)}
            leftIcon={<BookOpen className="w-3.5 h-3.5" />}
          >
            {rec?.prerequisite_concept_name
              ? `Review Prerequisite: ${rec.prerequisite_concept_name}`
              : 'Open Study Guide'}
          </PrimaryButton>
          <SecondaryButton
            size="sm"
            onClick={() => onRetake(result.concept_id)}
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Retake Quiz
          </SecondaryButton>
          <button
            type="button"
            onClick={onReturnDashboard}
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-[var(--pn-navy)] dark:text-[#7CAEFF] hover:underline"
          >
            <span>Return to Overview</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </DashboardCard>

      {/* Adaptive Recommendation */}
      {rec && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--pn-text-secondary)]">
            Recommended Next Action
          </h2>
          <RecommendationCard
            recommendation={rec}
            onStudy={onReadNote}
            onPractice={onRetake}
          />
        </div>
      )}

      {/* Question Breakdown & Explanations */}
      <section className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--pn-text-secondary)]">
          Answer Review ({result.items.length} questions)
        </h2>

        <div className="space-y-4">
          {result.items.map((item, idx) => (
            <DashboardCard key={item.question_id}>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] leading-relaxed">
                    <span className="text-[#3B82F6] mr-1.5">Q{idx + 1}.</span>
                    {item.question_text}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                      item.is_correct
                        ? 'bg-[var(--pn-mint)] text-[#12784E] dark:text-[#4ADE80]'
                        : 'bg-[#FFF0E6] dark:bg-[#38261E] text-[#B91C1C] dark:text-[#FCA5A5]'
                    }`}
                  >
                    {item.is_correct ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" /> Incorrect
                      </>
                    )}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {item.options.map((opt) => {
                    const isUser = item.selected_option === opt.id;
                    const isCorrect = item.correct_option === opt.id;

                    let style = 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]';
                    if (isCorrect) {
                      style = 'bg-[var(--pn-mint)] border-[#16A36A]/40 text-[var(--pn-navy)] dark:text-[#F1F5F9] font-semibold';
                    } else if (isUser && !item.is_correct) {
                      style = 'bg-[#FFF0E6] dark:bg-[#38261E] border-[#E45D5D]/40 text-[#B91C1C] dark:text-[#FCA5A5] font-medium';
                    }

                    return (
                      <div
                        key={opt.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${style}`}
                      >
                        <div>
                          <span className="font-bold mr-2">{opt.id}.</span>
                          <span>{opt.text}</span>
                        </div>
                        <div className="shrink-0 text-[10px] font-bold uppercase">
                          {isCorrect && <span className="text-[#16A36A]">Correct</span>}
                          {isUser && !isCorrect && <span className="text-[#E45D5D]">Your Choice</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/15 text-xs text-[var(--pn-navy)] dark:text-[#E2E8F0] flex items-start gap-2.5">
                  <HelpCircle className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong>Explanation: </strong>
                    {item.explanation}
                  </div>
                </div>
              </div>
            </DashboardCard>
          ))}
        </div>
      </section>
    </div>
  );
};
