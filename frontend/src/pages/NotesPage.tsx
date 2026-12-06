import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FileText,
  Printer,
  Sparkles,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import type {
  AssessmentSubmissionResult,
  DynamicNotesBundle,
  NoteResponse,
  SecureQuestion,
  SubjectDetail,
} from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { SearchBar } from '../components/ui/SearchBar';
import { LoadingSkeleton } from '../components/ui/EmptyState';

interface NotesPageProps {
  onStartTest: (conceptId: string) => void;
  onOpenLecture: () => void;
}

export const NotesPage: React.FC<NotesPageProps> = ({ onStartTest, onOpenLecture }) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [bundle, setBundle] = useState<DynamicNotesBundle | null>(null);
  const [mode, setMode] = useState<'concept' | 'weak' | 'strong' | 'combined'>('concept');
  const [selectedConceptId, setSelectedConceptId] = useState<string>('');
  const [conceptNote, setConceptNote] = useState<NoteResponse | null>(null);
  const [microQuestion, setMicroQuestion] = useState<SecureQuestion | null>(null);
  const [microSelected, setMicroSelected] = useState<string>('');
  const [microResult, setMicroResult] = useState<AssessmentSubmissionResult | null>(null);
  const [checkingMicro, setCheckingMicro] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [noteLoading, setNoteLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        setLoading(true);
        const [subjs, dynBundle] = await Promise.all([
          apiClient.getSubjects(studentId),
          apiClient.getDynamicNotesBundle(studentId),
        ]);
        if (!active) return;
        setSubjects(subjs);
        setBundle(dynBundle);

        const initialExpanded: Record<string, boolean> = {};
        subjs.forEach((s) => {
          initialExpanded[s.id] = true;
        });
        setExpandedSubjects(initialExpanded);

        const firstConcept = subjs[0]?.topics[0]?.concepts[0]?.id || '';
        setSelectedConceptId(firstConcept);

        if (firstConcept) {
          const [note, qs] = await Promise.all([
            apiClient.getNote(firstConcept, studentId, false),
            apiClient.getAssessmentQuestions(firstConcept, 1, studentId).catch(() => []),
          ]);
          if (!active) return;
          setConceptNote(note);
          setMicroQuestion(qs[0] || null);
        } else {
          setConceptNote(null);
          setMicroQuestion(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [studentId]);

  const handleSelectConcept = async (cid: string) => {
    setMode('concept');
    setSelectedConceptId(cid);
    setMicroSelected('');
    setMicroResult(null);
    setNoteLoading(true);
    try {
      const [note, qs] = await Promise.all([
        apiClient.getNote(cid, studentId, false),
        apiClient.getAssessmentQuestions(cid, 1, studentId).catch(() => []),
      ]);
      setConceptNote(note);
      setMicroQuestion(qs[0] || null);
    } finally {
      setNoteLoading(false);
    }
  };

  const handleCheckMicro = async () => {
    if (!microQuestion || !microSelected) return;
    setCheckingMicro(true);
    try {
      const res = await apiClient.submitAssessment({
        student_id: studentId,
        concept_id: selectedConceptId,
        answers: [{ question_id: microQuestion.id, selected_option: microSelected }],
      });
      setMicroResult(res);
      await refreshUser();
    } finally {
      setCheckingMicro(false);
    }
  };

  const handleCustomizeNote = async (focus: string) => {
    setRegenerating(true);
    try {
      const updated = await apiClient.generateNoteWithAI({
        concept_id: selectedConceptId,
        student_id: studentId,
        focus_areas: [focus],
      });
      setConceptNote(updated);
      showToast('Study guide simplified with examples', { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to customize note', { description: err?.message, variant: 'error' });
    } finally {
      setRegenerating(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={0} rows={4} />;
  }

  const activeMarkdown =
    mode === 'concept'
      ? conceptNote?.markdown_content || ''
      : mode === 'weak'
      ? bundle?.weak_notes.markdown_content || ''
      : mode === 'strong'
      ? bundle?.strong_notes.markdown_content || ''
      : bundle?.combined_notes.markdown_content || '';

  const bundleMeta =
    mode === 'weak'
      ? {
          badge: 'Weak Concept Review Sheet',
          tone: 'bg-[var(--pn-peach)] text-[#B45309] dark:text-[#FBBF24] border-[#E5A13B]/30',
        }
      : mode === 'strong'
      ? {
          badge: 'Strong Concept Retention Sheet',
          tone: 'bg-[var(--pn-mint)] text-[#12784E] dark:text-[#4ADE80] border-[#16A36A]/30',
        }
      : mode === 'combined'
      ? {
          badge: 'Combined Course Synthesis',
          tone: 'bg-[var(--pn-sky)] text-[#1D4ED8] dark:text-[#7CAEFF] border-[#3B82F6]/30',
        }
      : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Digital Study Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            My Notes
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Read structured concept study guides with rendered mathematics, or switch between your Weak, Strong, and Combined review bundles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <SecondaryButton
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="w-3.5 h-3.5" />}
          >
            Print Notes
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={onOpenLecture}>
            Watch Related Clip
          </SecondaryButton>
          {mode === 'concept' && selectedConceptId && (
            <PrimaryButton
              size="sm"
              onClick={() => onStartTest(selectedConceptId)}
              leftIcon={<CheckSquare className="w-3.5 h-3.5" />}
            >
              Practice Concept
            </PrimaryButton>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Review Bundles + Subject-organized Concepts */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 no-print">
          <DashboardCard title="Dynamic Review Bundles" padding="sm">
            <div className="space-y-1.5">
              {[
                {
                  id: 'weak' as const,
                  label: 'Weak Concept Review',
                  sub: 'Gaps & mistake remediation',
                  dot: 'bg-[#E5A13B]',
                },
                {
                  id: 'strong' as const,
                  label: 'Strong Concept Review',
                  sub: 'Mastered foundations',
                  dot: 'bg-[#16A36A]',
                },
                {
                  id: 'combined' as const,
                  label: 'Combined Synthesis',
                  sub: 'Full course summary',
                  dot: 'bg-[#3B82F6]',
                },
              ].map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                      active
                        ? 'bg-[var(--pn-sky)] border-[#3B82F6]/40 shadow-[var(--pn-shadow-sm)]'
                        : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] hover:border-[#3B82F6]/30'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${item.dot}`} />
                    <div>
                      <div className="text-xs font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[var(--pn-text-secondary)]">{item.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </DashboardCard>

          <DashboardCard title="Concept Study Guides" padding="sm">
            <div className="space-y-3">
              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Filter notes by concept..."
              />

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {subjects.map((subj) => {
                  const isOpen = expandedSubjects[subj.id] ?? true;
                  const matchingTopics = subj.topics
                    .map((t) => ({
                      ...t,
                      concepts: t.concepts.filter(
                        (c) =>
                          !searchQuery.trim() ||
                          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          t.name.toLowerCase().includes(searchQuery.toLowerCase())
                      ),
                    }))
                    .filter((t) => t.concepts.length > 0);

                  if (matchingTopics.length === 0) return null;

                  return (
                    <div key={subj.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubjects((p) => ({ ...p, [subj.id]: !isOpen }))
                        }
                        className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]"
                      >
                        <span className="truncate">{subj.name}</span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>

                      {isOpen &&
                        matchingTopics.map((topic) => (
                          <div key={topic.id} className="space-y-1 pl-2">
                            <div className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)]">
                              {topic.name}
                            </div>
                            {topic.concepts.map((c) => {
                              const isSelected = mode === 'concept' && selectedConceptId === c.id;
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => handleSelectConcept(c.id)}
                                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 ${
                                    isSelected
                                      ? 'bg-[var(--pn-sky)] text-[#1D4ED8] dark:text-[#7CAEFF] font-semibold'
                                      : 'text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]'
                                  }`}
                                >
                                  <span className="truncate flex items-center gap-2">
                                    <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                    {c.name}
                                  </span>
                                  <span className="tabular-nums text-[11px] text-[var(--pn-text-secondary)] shrink-0">
                                    {Math.round(c.student_mastery * 100)}%
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </DashboardCard>
        </aside>

        {/* Main Reading Canvas */}
        <article className="lg:col-span-8">
          <DashboardCard padding="lg" className="min-h-[540px]">
            {noteLoading ? (
              <LoadingSkeleton cards={0} rows={4} />
            ) : mode === 'concept' && !conceptNote ? (
              <div className="py-12 text-center space-y-2 max-w-md mx-auto">
                <h2 className="text-lg font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                  No study notes yet
                </h2>
                <p className="text-sm text-[var(--pn-text-secondary)]">
                  Create your own custom subject and concepts in My Learning to generate study guides and quick checks here.
                </p>
              </div>
            ) : (
              <div className="max-w-[68ch] space-y-6">
                {mode === 'concept' && conceptNote && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--pn-border)]">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
                        {conceptNote.concept_name}
                      </span>
                      <h2 className="text-xl font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] mt-0.5">
                        {conceptNote.title}
                      </h2>
                    </div>
                    <SecondaryButton
                      size="sm"
                      loading={regenerating}
                      onClick={() => handleCustomizeNote('simple intuition and step-by-step example')}
                      leftIcon={<Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />}
                      className="no-print"
                    >
                      Simplify with Examples
                    </SecondaryButton>
                  </div>
                )}

                {bundleMeta && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--pn-border)]">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${bundleMeta.tone}`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {bundleMeta.badge}
                    </span>
                    {bundle?.is_fact_verified && (
                      <span className="text-[11px] font-medium text-[#16A36A]">
                        Grounded in verified curriculum &amp; transcripts
                      </span>
                    )}
                  </div>
                )}

                <MarkdownRenderer content={activeMarkdown} />

                {mode === 'concept' && microQuestion && (
                  <div className="mt-8 pt-6 border-t border-[var(--pn-border)] space-y-4 no-print">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
                      Quick Concept Check
                    </div>
                    <p className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {microQuestion.question_text}
                    </p>
                    <div className="space-y-2">
                      {microQuestion.options.map((opt) => (
                        <label
                          key={opt.id}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer ${
                            microSelected === opt.id
                              ? 'bg-[var(--pn-sky)] border-[#3B82F6] text-[var(--pn-navy)] dark:text-[#F1F5F9] font-semibold'
                              : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] text-[var(--pn-text)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="micro-check"
                            checked={microSelected === opt.id}
                            onChange={() => setMicroSelected(opt.id)}
                            className="accent-[#3B82F6]"
                          />
                          <span>
                            {opt.id}. {opt.text}
                          </span>
                        </label>
                      ))}
                    </div>
                    <PrimaryButton
                      size="sm"
                      onClick={handleCheckMicro}
                      disabled={!microSelected}
                      loading={checkingMicro}
                    >
                      Check Answer
                    </PrimaryButton>

                    {microResult && microResult.items[0] && (
                      <div className="p-4 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] space-y-2 text-xs">
                        <div
                          className={`font-bold ${
                            microResult.items[0].is_correct ? 'text-[#16A36A]' : 'text-[#E45D5D]'
                          }`}
                        >
                          {microResult.items[0].is_correct
                            ? 'Correct! Mastery & XP updated.'
                            : `Incorrect — Correct answer: ${microResult.items[0].correct_option}`}
                        </div>
                        <p className="text-[var(--pn-text-secondary)]">{microResult.items[0].explanation}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </DashboardCard>
        </article>
      </div>
    </div>
  );
};
