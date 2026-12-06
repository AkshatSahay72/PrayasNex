import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Info,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ConceptSummary, NoteResponse } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';
import { AskDoubtModal } from '../components/AskDoubtModal';

interface ConceptStudyPageProps {
  conceptId: string;
  onBack: () => void;
  onStartTest: (conceptId: string) => void;
  onNavigatePrerequisite?: (prereqId: string) => void;
}

export const ConceptStudyPage: React.FC<ConceptStudyPageProps> = ({
  conceptId,
  onBack,
  onStartTest,
  onNavigatePrerequisite,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [concept, setConcept] = useState<ConceptSummary | null>(null);
  const [note, setNote] = useState<NoteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showDoubtModal, setShowDoubtModal] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [conceptData, noteData] = await Promise.all([
        apiClient.getConcept(conceptId, studentId),
        apiClient.getNote(conceptId, studentId, false),
      ]);
      setConcept(conceptData);
      setNote(noteData);
    } catch (err: any) {
      setError(err?.message || 'Failed to load concept study guide.');
    } finally {
      setLoading(false);
    }
  }, [conceptId, studentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerateAINote = async (focusType: string) => {
    try {
      setGenerating(true);
      const newNote = await apiClient.generateNoteWithAI({
        concept_id: conceptId,
        student_id: studentId,
        focus_areas: [focusType],
      });
      setNote(newNote);
      showToast('Study guide refined with AI', { description: focusType, variant: 'success' });
    } catch (err: any) {
      showToast('Could not refine study guide', { description: err?.message, variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyNote = async () => {
    if (!note?.markdown_content) return;
    try {
      await navigator.clipboard.writeText(note.markdown_content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto">
        <LoadingSkeleton cards={0} rows={4} />
      </div>
    );
  }

  if (error || !concept || !note) {
    return (
      <div className="max-w-2xl mx-auto">
        <EmptyState
          title="Unable to load study guide"
          description={error || 'Concept note could not be found.'}
          action={
            <div className="flex gap-2">
              <SecondaryButton onClick={onBack}>Back</SecondaryButton>
              <PrimaryButton onClick={loadData}>Retry</PrimaryButton>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <SecondaryButton size="sm" onClick={onBack} leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}>
          Back to My Learning
        </SecondaryButton>
        <MasteryBadge status={concept.student_status} mastery={concept.student_mastery} />
      </div>

      <DashboardCard padding="lg">
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-[var(--pn-border)]">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
                  Concept Study Guide
                </span>
                {note.is_ai_generated && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-lavender)] text-[#6D28D9] dark:text-[#C4B5FD]">
                    <Sparkles className="w-3 h-3" /> AI-Refined
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                {concept.name}
              </h1>
              {concept.description && (
                <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
                  {concept.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton size="sm" onClick={() => setShowDoubtModal(true)}>
                Ask a Doubt
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                onClick={handleCopyNote}
                leftIcon={copied ? <Check className="w-3.5 h-3.5 text-[#16A36A]" /> : <Copy className="w-3.5 h-3.5" />}
              >
                {copied ? 'Copied' : 'Copy Notes'}
              </SecondaryButton>
            </div>
          </div>

          {concept.prerequisite_concept_name && concept.prerequisite_concept_id && (
            <div className="p-4 rounded-2xl bg-[var(--pn-peach)] border border-[#E5A13B]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                <Info className="w-4 h-4 text-[#C27803] shrink-0" />
                <span>
                  Foundational prerequisite: <strong>{concept.prerequisite_concept_name}</strong>
                </span>
              </div>
              {onNavigatePrerequisite && (
                <button
                  type="button"
                  onClick={() => onNavigatePrerequisite(concept.prerequisite_concept_id!)}
                  className="inline-flex items-center gap-1 font-semibold text-[#B45309] dark:text-[#FBBF24] hover:underline shrink-0"
                >
                  <span>Review Prerequisite</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Refine with AI Controls */}
          <div className="p-4 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#3B82F6]" />
              Refine Study Guide Focus
            </span>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton
                size="sm"
                loading={generating}
                onClick={() => handleGenerateAINote('Intuitive real-world analogies and mental models')}
              >
                Analogies &amp; Intuition
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                loading={generating}
                onClick={() => handleGenerateAINote('Technical architecture, deep mechanics, and formulas')}
              >
                Technical Deep Dive
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                loading={generating}
                onClick={() => handleGenerateAINote('Common exam traps, misconceptions, and pitfalls')}
              >
                Pitfalls &amp; Traps
              </SecondaryButton>
            </div>
          </div>

          {/* Note Markdown Content */}
          <article className="pt-2">
            <MarkdownRenderer content={note.markdown_content} />
          </article>

          <div className="pt-6 border-t border-[var(--pn-border)] flex flex-col sm:flex-row items-center justify-between gap-3">
            <SecondaryButton onClick={onBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Back to My Learning
            </SecondaryButton>
            <PrimaryButton
              onClick={() => onStartTest(concept.id)}
              leftIcon={<Zap className="w-4 h-4" />}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Practice Concept Assessment
            </PrimaryButton>
          </div>
        </div>
      </DashboardCard>

      <AskDoubtModal
        open={showDoubtModal}
        conceptId={concept.id}
        conceptName={concept.name}
        onClose={() => setShowDoubtModal(false)}
      />
    </div>
  );
};
