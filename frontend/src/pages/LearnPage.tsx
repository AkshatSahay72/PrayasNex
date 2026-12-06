import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Loader2,
  Plus,
  Sparkles,
  Zap,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { SubjectDetail, SecureQuestion, DiagnosticResult } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { SearchBar } from '../components/ui/SearchBar';
import { Modal } from '../components/ui/Modal';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';
import { GenerateSubjectModal } from '../components/GenerateSubjectModal';
import { SubjectCatalogModal } from '../components/SubjectCatalogModal';

interface LearnPageProps {
  onSelectConcept: (conceptId: string) => void;
  onStartTest: (conceptId: string) => void;
}

type ModalType = 'subject' | 'topic' | 'concept' | 'question' | 'ai_curriculum' | 'ai_concept' | null;

export const LearnPage: React.FC<LearnPageProps> = ({
  onSelectConcept,
  onStartTest,
}) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});

  // Modal states
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [showAiGenerateModal, setShowAiGenerateModal] = useState(false);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedConceptId, setSelectedConceptId] = useState<string>('');

  // Form fields
  const [subjectName, setSubjectName] = useState('');
  const [subjectDescription, setSubjectDescription] = useState('');
  const [topicName, setTopicName] = useState('');
  const [topicDescription, setTopicDescription] = useState('');
  const [conceptName, setConceptName] = useState('');
  const [conceptDescription, setConceptDescription] = useState('');
  const [conceptPrereqId, setConceptPrereqId] = useState('');
  const [conceptNote, setConceptNote] = useState('');

  const [qText, setQText] = useState('');
  const [qOptionA, setQOptionA] = useState('');
  const [qOptionB, setQOptionB] = useState('');
  const [qOptionC, setQOptionC] = useState('');
  const [qOptionD, setQOptionD] = useState('');
  const [qCorrect, setQCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');

  const [aiSubjectName, setAiSubjectName] = useState('');
  const [aiSubjectDesc, setAiSubjectDesc] = useState('');
  const [aiTopicCount, setAiTopicCount] = useState<number>(3);
  const [aiConceptCount, setAiConceptCount] = useState<number>(2);
  const [aiConceptHint, setAiConceptHint] = useState('');

  // Diagnostic modal states
  const [activeDiagnosticSubject, setActiveDiagnosticSubject] = useState<{ id: string; name: string } | null>(null);
  const [diagnosticQuestions, setDiagnosticQuestions] = useState<SecureQuestion[]>([]);
  const [diagnosticAnswers, setDiagnosticAnswers] = useState<Record<string, string>>({});
  const [diagnosticCurrentIndex, setDiagnosticCurrentIndex] = useState<number>(0);
  const [diagnosticLoading, setDiagnosticLoading] = useState<boolean>(false);
  const [diagnosticSubmitting, setDiagnosticSubmitting] = useState<boolean>(false);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [diagnosticResult, setDiagnosticResult] = useState<DiagnosticResult | null>(null);

  const fetchSubjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getMySubjects();
      setSubjects(data);
      const exp: Record<string, boolean> = {};
      data.forEach((s) => s.topics.forEach((t) => { exp[t.id] = true; }));
      setExpandedTopics((prev) => ({ ...exp, ...prev }));
    } catch (err: any) {
      setError(err?.message || 'Failed to load curriculum');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const resetForms = useCallback(() => {
    setActiveModal(null);
    setModalError(null);
    setSubjectName('');
    setSubjectDescription('');
    setTopicName('');
    setTopicDescription('');
    setConceptName('');
    setConceptDescription('');
    setConceptPrereqId('');
    setConceptNote('');
    setQText('');
    setQOptionA('');
    setQOptionB('');
    setQOptionC('');
    setQOptionD('');
    setQCorrect('A');
    setQExplanation('');
    setQDifficulty('medium');
    setAiSubjectName('');
    setAiSubjectDesc('');
    setAiConceptHint('');
  }, []);

  const allConcepts: { id: string; name: string }[] = [];
  subjects.forEach((s) => {
    s.topics.forEach((t) => {
      t.concepts.forEach((c) => {
        allConcepts.push({ id: c.id, name: `${c.name} (${t.name})` });
      });
    });
  });

  const startDiagnosticTest = async (subjectId: string, subjName: string) => {
    try {
      setDiagnosticLoading(true);
      setDiagnosticResult(null);
      setDiagnosticError(null);
      setActiveDiagnosticSubject({ id: subjectId, name: subjName });
      setDiagnosticAnswers({});
      setDiagnosticCurrentIndex(0);
      const qs = await apiClient.getDiagnosticQuestions(subjectId);
      setDiagnosticQuestions(qs);
    } catch (err: any) {
      setDiagnosticError(err?.message || 'Failed to load diagnostic questions.');
    } finally {
      setDiagnosticLoading(false);
    }
  };

  const handleSubmitDiagnostic = async () => {
    if (!activeDiagnosticSubject) return;
    try {
      setDiagnosticSubmitting(true);
      setDiagnosticError(null);
      const answersPayload = diagnosticQuestions.map((q) => ({
        question_id: q.id,
        concept_id: q.concept_id,
        selected_option: diagnosticAnswers[q.id] || 'A',
      }));
      const res = await apiClient.submitDiagnostic({
        student_id: studentId,
        subject_id: activeDiagnosticSubject.id,
        answers: answersPayload,
      });
      setDiagnosticResult(res);
      await fetchSubjects();
      await refreshUser();
    } catch (err: any) {
      setDiagnosticError(err?.message || 'Failed to submit diagnostic assessment');
    } finally {
      setDiagnosticSubmitting(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim()) return;
    try {
      setModalSubmitting(true);
      setModalError(null);
      await apiClient.createSubject({
        name: subjectName.trim(),
        description: subjectDescription.trim() || undefined,
      });
      showToast(`Subject "${subjectName.trim()}" created`, { variant: 'success' });
      resetForms();
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to create subject');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleAIGenerateCurriculum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiSubjectName.trim()) return;
    try {
      setModalSubmitting(true);
      setModalError(null);
      const generated = await apiClient.generateCurriculum({
        subject_name: aiSubjectName.trim(),
        description: aiSubjectDesc.trim() || undefined,
        num_topics: Number(aiTopicCount) || 3,
        concepts_per_topic: Number(aiConceptCount) || 2,
        student_id: studentId,
      });
      showToast(`Curriculum "${generated.name}" generated`, { variant: 'success' });
      resetForms();
      await fetchSubjects();
      startDiagnosticTest(generated.id, generated.name);
    } catch (err: any) {
      setModalError(err?.message || 'Failed to generate curriculum');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleAIGenerateConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopicId || !aiConceptHint.trim()) return;
    try {
      setModalSubmitting(true);
      setModalError(null);
      const concept = await apiClient.generateConceptWithAI(selectedTopicId, {
        concept_hint: aiConceptHint.trim(),
      });
      showToast(`Concept "${concept.name}" generated`, { variant: 'success' });
      resetForms();
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to generate concept');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId || !topicName.trim()) return;
    try {
      setModalSubmitting(true);
      setModalError(null);
      await apiClient.createTopic(selectedSubjectId, {
        name: topicName.trim(),
        description: topicDescription.trim() || undefined,
      });
      showToast(`Topic "${topicName.trim()}" created`, { variant: 'success' });
      resetForms();
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to create topic');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateConcept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTopicId || !conceptName.trim()) return;
    try {
      setModalSubmitting(true);
      setModalError(null);
      await apiClient.createConcept(selectedTopicId, {
        name: conceptName.trim(),
        description: conceptDescription.trim() || undefined,
        prerequisite_concept_id: conceptPrereqId || undefined,
        initial_note_markdown: conceptNote.trim() || undefined,
      });
      showToast(`Concept "${conceptName.trim()}" created`, { variant: 'success' });
      resetForms();
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to create concept');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConceptId || !qText.trim() || !qExplanation.trim()) return;
    if (!qOptionA.trim() || !qOptionB.trim() || !qOptionC.trim() || !qOptionD.trim()) {
      setModalError('Please fill in all four options (A, B, C, D).');
      return;
    }
    try {
      setModalSubmitting(true);
      setModalError(null);
      await apiClient.createQuestion({
        concept_id: selectedConceptId,
        question_text: qText.trim(),
        options: [
          { id: 'A', text: qOptionA.trim() },
          { id: 'B', text: qOptionB.trim() },
          { id: 'C', text: qOptionC.trim() },
          { id: 'D', text: qOptionD.trim() },
        ],
        correct_option: qCorrect,
        explanation: qExplanation.trim(),
        difficulty: qDifficulty,
      });
      showToast('Validated MCQ added to concept pool', { variant: 'success' });
      resetForms();
      await fetchSubjects();
    } catch (err: any) {
      setModalError(err?.message || 'Failed to create question');
    } finally {
      setModalSubmitting(false);
    }
  };

  const filteredSubjects = subjects
    .map((s) => {
      const q = searchQuery.trim().toLowerCase();
      const filteredTopics = s.topics
        .map((t) => {
          const topicMatches = !q || t.name.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
          const filteredConcepts = t.concepts.filter((c) => {
            const matchesSearch =
              topicMatches ||
              c.name.toLowerCase().includes(q) ||
              (c.description && c.description.toLowerCase().includes(q));
            const matchesStatus = statusFilter === 'all' || c.student_status === statusFilter;
            return matchesSearch && matchesStatus;
          });
          if (filteredConcepts.length > 0 || (topicMatches && statusFilter === 'all')) {
            return { ...t, concepts: filteredConcepts };
          }
          return null;
        })
        .filter((t): t is typeof s.topics[0] => t !== null);

      if (filteredTopics.length > 0 || (!q && statusFilter === 'all')) {
        return { ...s, topics: filteredTopics };
      }
      return null;
    })
    .filter((s): s is SubjectDetail => s !== null);

  if (loading) {
    return <LoadingSkeleton cards={2} rows={4} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load curriculum"
        description={error}
        action={<PrimaryButton onClick={fetchSubjects}>Retry</PrimaryButton>}
      />
    );
  }

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] focus:outline-none focus:border-[#3B82F6]';

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Structured Curriculum
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            My Learning
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Navigate subjects, topics, and prerequisite-linked concepts. Take a Baseline Diagnostic anytime to map your starting mastery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrimaryButton
            size="sm"
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            onClick={() => setShowAiGenerateModal(true)}
          >
            Generate Subject with AI
          </PrimaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<BookOpen className="w-3.5 h-3.5" />}
            onClick={() => setShowCatalogModal(true)}
          >
            Browse Catalog
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => {
              resetForms();
              setActiveModal('subject');
            }}
          >
            Add Subject
          </SecondaryButton>
        </div>
      </header>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search subjects, topics, or concepts..."
          className="flex-1"
        />
        <select
          aria-label="Filter concepts by mastery status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)] shadow-[var(--pn-shadow-sm)]"
        >
          <option value="all">All Mastery States</option>
          <option value="not_started">Not Attempted</option>
          <option value="weak">Needs Attention</option>
          <option value="needs_practice">Developing</option>
          <option value="strong">Mastered</option>
        </select>
      </div>

      {/* Subject -> Topic -> Concept Hierarchy */}
      {filteredSubjects.length === 0 ? (
        <EmptyState
          title="No curriculum items found"
          description={
            searchQuery || statusFilter !== 'all'
              ? 'Try clearing your search or status filter.'
              : 'Your workspace is empty. Generate a personalized subject with AI or enroll from the catalog.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <PrimaryButton onClick={() => setShowAiGenerateModal(true)}>
                Generate Subject with AI
              </PrimaryButton>
              <SecondaryButton onClick={() => setShowCatalogModal(true)}>
                Browse Catalog
              </SecondaryButton>
            </div>
          }
        />
      ) : (
        <div className="space-y-6">
          {filteredSubjects.map((subject) => (
            <DashboardCard key={subject.id} padding="lg">
              <div className="space-y-6">
                {/* Subject Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--pn-border)]">
                  <div>
                    <h2 className="text-xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {subject.name}
                    </h2>
                    {subject.description && (
                      <p className="text-xs text-[var(--pn-text-secondary)] mt-1 max-w-2xl">
                        {subject.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <PrimaryButton
                      size="sm"
                      leftIcon={<Zap className="w-3.5 h-3.5" />}
                      onClick={() => startDiagnosticTest(subject.id, subject.name)}
                    >
                      Baseline Diagnostic
                    </PrimaryButton>
                    <SecondaryButton
                      size="sm"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        resetForms();
                        setSelectedSubjectId(subject.id);
                        setActiveModal('topic');
                      }}
                    >
                      Add Topic
                    </SecondaryButton>
                  </div>
                </div>

                {/* Topics */}
                {subject.topics.length === 0 ? (
                  <p className="text-xs text-[var(--pn-text-secondary)] text-center py-4">
                    No topics in this subject yet. Click &ldquo;Add Topic&rdquo; above.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {subject.topics.map((topic) => {
                      const isExpanded = expandedTopics[topic.id] ?? true;
                      return (
                        <div
                          key={topic.id}
                          className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)]/50 overflow-hidden"
                        >
                          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[var(--pn-surface-subtle)]">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTopics((p) => ({ ...p, [topic.id]: !isExpanded }))
                              }
                              className="flex items-center gap-2 text-left"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[var(--pn-text-secondary)]" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-[var(--pn-text-secondary)]" />
                              )}
                              <div>
                                <div className="text-sm font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                                  {topic.name}
                                </div>
                                {topic.description && (
                                  <div className="text-[11px] text-[var(--pn-text-secondary)]">
                                    {topic.description}
                                  </div>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-2">
                              <SecondaryButton
                                size="sm"
                                leftIcon={<Sparkles className="w-3 h-3 text-[#3B82F6]" />}
                                onClick={() => {
                                  resetForms();
                                  setSelectedTopicId(topic.id);
                                  setActiveModal('ai_concept');
                                }}
                              >
                                AI Concept
                              </SecondaryButton>
                              <SecondaryButton
                                size="sm"
                                leftIcon={<Plus className="w-3 h-3" />}
                                onClick={() => {
                                  resetForms();
                                  setSelectedTopicId(topic.id);
                                  setConceptNote(`# ${topic.name}: New Concept\n\n## Overview\nCore learning guide.`);
                                  setActiveModal('concept');
                                }}
                              >
                                Add Concept
                              </SecondaryButton>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="divide-y divide-[var(--pn-border)] bg-[var(--pn-surface)]">
                              {topic.concepts.length === 0 ? (
                                <div className="p-4 text-xs text-[var(--pn-text-secondary)] text-center">
                                  No concepts match the current filter.
                                </div>
                              ) : (
                                topic.concepts.map((concept, idx) => {
                                  const nextAction =
                                    concept.student_status === 'strong'
                                      ? 'Advance or refresh'
                                      : concept.student_status === 'weak'
                                      ? 'Review guide & practice'
                                      : concept.student_status === 'needs_practice'
                                      ? 'Practice to reach 80%'
                                      : 'Start with study guide';

                                  return (
                                    <div
                                      key={concept.id}
                                      className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[var(--pn-surface-subtle)]/40"
                                    >
                                      <div className="space-y-1.5 min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="text-xs font-mono font-bold text-[var(--pn-text-secondary)]">
                                            0{idx + 1}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => onSelectConcept(concept.id)}
                                            className="text-sm sm:text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] hover:text-[#3B82F6] text-left"
                                          >
                                            {concept.name}
                                          </button>
                                          <MasteryBadge
                                            status={concept.student_status}
                                            mastery={concept.student_mastery}
                                          />
                                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)] tabular-nums">
                                            {concept.questions_count} MCQs
                                          </span>
                                        </div>

                                        {concept.description && (
                                          <p className="text-xs text-[var(--pn-text-secondary)] max-w-2xl">
                                            {concept.description}
                                          </p>
                                        )}

                                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--pn-text-secondary)]">
                                          {concept.prerequisite_concept_name && (
                                            <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#FBBF24] font-medium">
                                              <GitBranch className="w-3 h-3" />
                                              Prerequisite: {concept.prerequisite_concept_name}
                                            </span>
                                          )}
                                          <span className="text-[#3B82F6] dark:text-[#7CAEFF] font-medium">
                                            Suggested: {nextAction}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <SecondaryButton
                                          size="sm"
                                          onClick={() => {
                                            resetForms();
                                            setSelectedConceptId(concept.id);
                                            setActiveModal('question');
                                          }}
                                        >
                                          + MCQ
                                        </SecondaryButton>
                                        <SecondaryButton
                                          size="sm"
                                          leftIcon={<BookOpen className="w-3.5 h-3.5" />}
                                          onClick={() => onSelectConcept(concept.id)}
                                        >
                                          Study
                                        </SecondaryButton>
                                        <PrimaryButton
                                          size="sm"
                                          leftIcon={<Zap className="w-3.5 h-3.5" />}
                                          onClick={() => onStartTest(concept.id)}
                                        >
                                          Practice
                                        </PrimaryButton>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </DashboardCard>
          ))}
        </div>
      )}

      {/* Baseline Diagnostic Modal */}
      <Modal
        open={Boolean(activeDiagnosticSubject)}
        onClose={() => setActiveDiagnosticSubject(null)}
        title={
          diagnosticResult
            ? `Diagnostic Report: ${diagnosticResult.subject_name}`
            : `Baseline Diagnostic: ${activeDiagnosticSubject?.name || ''}`
        }
        subtitle="Assess prior knowledge across concepts to personalize your path"
        maxWidthClass="max-w-2xl"
      >
        {diagnosticLoading ? (
          <div className="py-10 text-center space-y-3 text-sm text-[var(--pn-text-secondary)]">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#3B82F6]" />
            <p>Loading diagnostic baseline questions...</p>
          </div>
        ) : diagnosticError && !diagnosticResult ? (
          <div className="p-4 rounded-xl bg-[#FFF0E6] dark:bg-[#38261E] border border-[#E45D5D]/35 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{diagnosticError}</span>
          </div>
        ) : diagnosticResult ? (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
              <div className="p-3.5 rounded-2xl bg-[var(--pn-sky)] border border-[#3B82F6]/20">
                <div className="text-2xl font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                  {diagnosticResult.overall_score}%
                </div>
                <div className="text-[11px] text-[var(--pn-text-secondary)]">Baseline Score</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[var(--pn-peach)] border border-[#E5A13B]/25">
                <div className="text-2xl font-bold text-[#B45309] dark:text-[#FBBF24]">
                  {diagnosticResult.weak_concept_count}
                </div>
                <div className="text-[11px] text-[var(--pn-text-secondary)]">Needs Attention</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[var(--pn-mint)] border border-[#16A36A]/25">
                <div className="text-2xl font-bold text-[#12784E] dark:text-[#4ADE80]">
                  {diagnosticResult.strong_concept_count}
                </div>
                <div className="text-[11px] text-[var(--pn-text-secondary)]">Mastered</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs text-[var(--pn-text)]">
              {diagnosticResult.summary_message}
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {diagnosticResult.concept_breakdown.map((item) => (
                <div
                  key={item.concept_id}
                  className="p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {item.concept_name}
                      </span>
                      <MasteryBadge status={item.status} />
                    </div>
                    <p className="text-[11px] text-[var(--pn-text-secondary)] mt-0.5">{item.recommendation}</p>
                  </div>
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setActiveDiagnosticSubject(null);
                      onSelectConcept(item.concept_id);
                    }}
                  >
                    Study
                  </SecondaryButton>
                </div>
              ))}
            </div>
          </div>
        ) : diagnosticQuestions.length > 0 ? (
          (() => {
            const q = diagnosticQuestions[diagnosticCurrentIndex];
            const isLast = diagnosticCurrentIndex === diagnosticQuestions.length - 1;
            return (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-xs text-[var(--pn-text-secondary)] tabular-nums">
                  <span className="font-semibold text-[#3B82F6]">{q.concept_name}</span>
                  <span>
                    Question {diagnosticCurrentIndex + 1} of {diagnosticQuestions.length}
                  </span>
                </div>
                <h4 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                  {q.question_text}
                </h4>
                <div className="space-y-2">
                  {q.options.map((opt) => {
                    const selected = diagnosticAnswers[q.id] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDiagnosticAnswers((p) => ({ ...p, [q.id]: opt.id }))}
                        className={`w-full text-left p-3.5 rounded-xl border text-xs flex items-center gap-3 ${
                          selected
                            ? 'bg-[var(--pn-sky)] border-[#3B82F6] font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]'
                            : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] text-[var(--pn-text)]'
                        }`}
                      >
                        <span className="font-bold">{opt.id}.</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between pt-2">
                  <SecondaryButton
                    size="sm"
                    disabled={diagnosticCurrentIndex === 0}
                    onClick={() => setDiagnosticCurrentIndex((i) => Math.max(0, i - 1))}
                  >
                    Previous
                  </SecondaryButton>
                  {isLast ? (
                    <PrimaryButton size="sm" loading={diagnosticSubmitting} onClick={handleSubmitDiagnostic}>
                      Finish Diagnostic
                    </PrimaryButton>
                  ) : (
                    <PrimaryButton
                      size="sm"
                      onClick={() =>
                        setDiagnosticCurrentIndex((i) => Math.min(diagnosticQuestions.length - 1, i + 1))
                      }
                    >
                      Next
                    </PrimaryButton>
                  )}
                </div>
              </div>
            );
          })()
        ) : null}
      </Modal>

      {/* Authoring Modals */}
      <Modal open={activeModal === 'subject'} onClose={resetForms} title="Add Subject">
        <form onSubmit={handleCreateSubject} className="space-y-4">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Subject Name</label>
            <input required value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className={inputClass} placeholder="e.g., Linear Algebra" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea rows={2} value={subjectDescription} onChange={(e) => setSubjectDescription(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Create Subject</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={activeModal === 'ai_curriculum'} onClose={resetForms} title="Generate Curriculum with AI" subtitle="Creates topics, prerequisite concepts, study guides, and validated MCQs">
        <form onSubmit={handleAIGenerateCurriculum} className="space-y-4">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Subject Name</label>
            <input required value={aiSubjectName} onChange={(e) => setAiSubjectName(e.target.value)} className={inputClass} placeholder="e.g., Neural Networks" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Focus / Description</label>
            <textarea rows={2} value={aiSubjectDesc} onChange={(e) => setAiSubjectDesc(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Topics</label>
              <input type="number" min={1} max={5} value={aiTopicCount} onChange={(e) => setAiTopicCount(Number(e.target.value))} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Concepts / Topic</label>
              <input type="number" min={1} max={4} value={aiConceptCount} onChange={(e) => setAiConceptCount(Number(e.target.value))} className={inputClass} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Generate Curriculum</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={activeModal === 'topic'} onClose={resetForms} title="Add Topic">
        <form onSubmit={handleCreateTopic} className="space-y-4">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Topic Name</label>
            <input required value={topicName} onChange={(e) => setTopicName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea rows={2} value={topicDescription} onChange={(e) => setTopicDescription(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Add Topic</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={activeModal === 'ai_concept'} onClose={resetForms} title="Generate Concept with AI">
        <form onSubmit={handleAIGenerateConcept} className="space-y-4">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Concept Name or Hint</label>
            <input required value={aiConceptHint} onChange={(e) => setAiConceptHint(e.target.value)} className={inputClass} placeholder="e.g., Adam Optimizer" />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Generate Concept</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={activeModal === 'concept'} onClose={resetForms} title="Add Concept">
        <form onSubmit={handleCreateConcept} className="space-y-4">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Concept Name</label>
            <input required value={conceptName} onChange={(e) => setConceptName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description</label>
            <input value={conceptDescription} onChange={(e) => setConceptDescription(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Prerequisite Concept (optional)</label>
            <select value={conceptPrereqId} onChange={(e) => setConceptPrereqId(e.target.value)} className={inputClass}>
              <option value="">None</option>
              {allConcepts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Initial Markdown Note</label>
            <textarea rows={3} value={conceptNote} onChange={(e) => setConceptNote(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Create Concept</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={activeModal === 'question'} onClose={resetForms} title="Add Validated MCQ">
        <form onSubmit={handleCreateQuestion} className="space-y-3">
          {modalError && <div className="text-xs text-[#E45D5D]">{modalError}</div>}
          <div>
            <label className="block text-xs font-semibold mb-1">Question</label>
            <textarea required rows={2} value={qText} onChange={(e) => setQText(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input required placeholder="Option A" value={qOptionA} onChange={(e) => setQOptionA(e.target.value)} className={inputClass} />
            <input required placeholder="Option B" value={qOptionB} onChange={(e) => setQOptionB(e.target.value)} className={inputClass} />
            <input required placeholder="Option C" value={qOptionC} onChange={(e) => setQOptionC(e.target.value)} className={inputClass} />
            <input required placeholder="Option D" value={qOptionD} onChange={(e) => setQOptionD(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold mb-1">Correct Option</label>
              <select value={qCorrect} onChange={(e) => setQCorrect(e.target.value as 'A' | 'B' | 'C' | 'D')} className={inputClass}>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Difficulty</label>
              <select value={qDifficulty} onChange={(e) => setQDifficulty(e.target.value as 'easy' | 'medium' | 'hard')} className={inputClass}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Explanation</label>
            <textarea required rows={2} value={qExplanation} onChange={(e) => setQExplanation(e.target.value)} className={inputClass} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={resetForms}>Cancel</SecondaryButton>
            <PrimaryButton size="sm" type="submit" loading={modalSubmitting}>Save Question</PrimaryButton>
          </div>
        </form>
      </Modal>

      <GenerateSubjectModal
        open={showAiGenerateModal}
        onClose={() => setShowAiGenerateModal(false)}
        onSuccess={async () => {
          setShowAiGenerateModal(false);
          await fetchSubjects();
          showToast('Subject generated and added to My Learning!', { variant: 'success' });
        }}
      />

      <SubjectCatalogModal
        open={showCatalogModal}
        onClose={() => setShowCatalogModal(false)}
        onEnrolled={async () => {
          await fetchSubjects();
          showToast('Enrolled in subject!', { variant: 'success' });
        }}
      />
    </div>
  );
};
