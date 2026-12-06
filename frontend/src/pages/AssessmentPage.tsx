import React, { useEffect, useState, useCallback } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, CheckSquare } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { SecureQuestion, AssessmentSubmissionResult } from '../types';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { ConfirmationDialog } from '../components/ui/Modal';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface AssessmentPageProps {
  conceptId: string;
  onCancel: () => void;
  onComplete: (result: AssessmentSubmissionResult) => void;
}

export const AssessmentPage: React.FC<AssessmentPageProps> = ({
  conceptId,
  onCancel,
  onComplete,
}) => {
  const { user, refreshUser } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [questions, setQuestions] = useState<SecureQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchQuestions = async () => {
      try {
        setLoading(true);
        setError(null);
        setSelectedAnswers({});
        setCurrentIndex(0);
        const data = await apiClient.getAssessmentQuestions(conceptId, 5, studentId);
        if (isMounted) {
          if (data.length === 0) {
            throw new Error(
              'No validated questions are available for this concept yet. Add or generate questions under My Learning.'
            );
          }
          setQuestions(data);
        }
      } catch (err: any) {
        if (isMounted) setError(err?.message || 'Failed to load test questions.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchQuestions();
    return () => {
      isMounted = false;
    };
  }, [conceptId]);

  const handleSelectOption = useCallback((questionId: string, optionId: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: optionId,
    }));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (loading || submitting || questions.length === 0 || showConfirmModal) return;
      const currentQ = questions[currentIndex];
      if (!currentQ) return;

      const key = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(key)) {
        handleSelectOption(currentQ.id, key);
      } else if (['1', '2', '3', '4'].includes(key)) {
        const indexMap = ['A', 'B', 'C', 'D'];
        const optLetter = indexMap[parseInt(key, 10) - 1];
        if (optLetter) handleSelectOption(currentQ.id, optLetter);
      } else if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, questions, handleSelectOption, loading, submitting, showConfirmModal]);

  const executeSubmission = async () => {
    setShowConfirmModal(false);
    try {
      setSubmitting(true);
      setError(null);
      const answersPayload = questions.map((q) => ({
        question_id: q.id,
        selected_option: selectedAnswers[q.id] || 'UNANSWERED',
      }));

      const result = await apiClient.submitAssessment({
        student_id: studentId,
        concept_id: conceptId,
        answers: answersPayload,
      });
      await refreshUser();
      onComplete(result);
    } catch (err: any) {
      setError(err?.message || 'Failed to submit assessment.');
      setSubmitting(false);
    }
  };

  const handlePreSubmit = () => {
    const unansweredCount = questions.filter((q) => !selectedAnswers[q.id]).length;
    if (unansweredCount > 0) {
      setShowConfirmModal(true);
    } else {
      executeSubmission();
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <LoadingSkeleton cards={0} rows={4} />
      </div>
    );
  }

  if (error || questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto">
        <EmptyState
          bookAccent={false}
          icon={<AlertCircle className="w-6 h-6 text-[#E45D5D]" />}
          title="Assessment Session Notice"
          description={error || 'Unable to load assessment questions.'}
          action={<SecondaryButton onClick={onCancel}>Return</SecondaryButton>}
        />
      </div>
    );
  }

  const currentQ = questions[currentIndex];
  const isLastQuestion = currentIndex === questions.length - 1;
  const answeredCount = questions.filter((q) => !!selectedAnswers[q.id]).length;
  const unansweredCount = questions.length - answeredCount;

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-2">
      {/* Progress & Question Navigation Header */}
      <div className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-5 shadow-[var(--pn-shadow-sm)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#3B82F6] dark:text-[#7CAEFF]">
              <CheckSquare className="w-4 h-4" />
              <span>{currentQ.concept_name || 'Concept Assessment'}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium capitalize bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)]">
              {currentQ.difficulty}
            </span>
          </div>
          <span className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] tabular-nums">
            Question {currentIndex + 1} of {questions.length}
          </span>
        </div>

        {/* Question Step Pills */}
        <div className="flex items-center gap-2">
          {questions.map((q, idx) => {
            const isAnswered = !!selectedAnswers[q.id];
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Jump to question ${idx + 1}`}
                className={`flex-1 h-2 rounded-full transition-all ${
                  isCurrent
                    ? 'bg-[#3B82F6]'
                    : isAnswered
                    ? 'bg-[#16A36A]'
                    : 'bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Distraction-Free Question Card */}
      <div className="rounded-3xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-6 sm:p-8 shadow-[var(--pn-shadow-md)] space-y-6">
        <h2 className="text-lg sm:text-xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9] leading-relaxed">
          {currentQ.question_text}
        </h2>

        <div className="space-y-3" role="radiogroup" aria-label="Assessment Options">
          {currentQ.options.map((opt) => {
            const isSelected = selectedAnswers[currentQ.id] === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleSelectOption(currentQ.id, opt.id)}
                className={`w-full text-left p-4 rounded-2xl border text-sm transition-all flex items-start gap-3.5 ${
                  isSelected
                    ? 'bg-[var(--pn-sky)] border-[#3B82F6] text-[var(--pn-navy)] dark:text-[#F1F5F9] font-semibold shadow-[var(--pn-shadow-sm)]'
                    : 'bg-[var(--pn-bg)] border-[var(--pn-border)] text-[var(--pn-text)] hover:border-[#3B82F6]/40 hover:bg-[var(--pn-surface-subtle)]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                    isSelected
                      ? 'bg-[#3B82F6] text-white'
                      : 'bg-[var(--pn-surface)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                  }`}
                >
                  {opt.id}
                </span>
                <span className="leading-relaxed pt-0.5">{opt.text}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--pn-text-secondary)] pt-1">
          <span>Tip: Press A, B, C, or D to choose an option.</span>
          <span className="tabular-nums font-medium">
            {answeredCount} of {questions.length} answered
          </span>
        </div>

        <div className="pt-5 border-t border-[var(--pn-border)] flex items-center justify-between gap-3">
          <SecondaryButton
            size="sm"
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentIndex === 0}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Previous
          </SecondaryButton>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-2 text-xs font-medium text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]"
            >
              Cancel
            </button>

            {isLastQuestion ? (
              <PrimaryButton onClick={handlePreSubmit} loading={submitting}>
                {submitting ? 'Evaluating...' : 'Submit Assessment'}
              </PrimaryButton>
            ) : (
              <PrimaryButton
                onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Next
              </PrimaryButton>
            )}
          </div>
        </div>
      </div>

      <ConfirmationDialog
        open={showConfirmModal}
        onCancel={() => setShowConfirmModal(false)}
        onConfirm={executeSubmission}
        title="Unanswered Questions"
        description={`You have ${unansweredCount} unanswered question${unansweredCount > 1 ? 's' : ''}. Submitting now will mark unanswered items as incorrect in your mastery evaluation.`}
        confirmLabel="Submit Anyway"
        cancelLabel="Review Questions"
      />
    </div>
  );
};
