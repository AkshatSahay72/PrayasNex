import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  MessageSquare,
  Mic,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  StudentPreferences,
  SubjectDetail,
  VoiceEvaluationResult,
} from '../types';
import { AudioRecorder } from '../components/ui/AudioRecorder';
import { DashboardCard, ProgressCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface VoicePracticePageProps {
  onSelectConcept: (conceptId: string) => void;
  onStartTest: (conceptId: string) => void;
}

export const VoicePracticePage: React.FC<VoicePracticePageProps> = ({
  onSelectConcept,
  onStartTest,
}) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [selectedConceptId, setSelectedConceptId] = useState<string>('');
  const [promptText, setPromptText] = useState<string>('Explain this concept clearly in your own words, including how it works.');
  const [prefs, setPrefs] = useState<StudentPreferences | null>(null);
  const [history, setHistory] = useState<VoiceEvaluationResult[]>([]);
  const [latestResult, setLatestResult] = useState<VoiceEvaluationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [subjs, prefData, hist] = await Promise.all([
          apiClient.getSubjects(studentId).catch(() => []),
          apiClient.getPreferences(studentId).catch(() => null),
          apiClient.getVoiceHistory(studentId).catch(() => []),
        ]);
        if (!active) return;
        setSubjects(subjs);
        setPrefs(prefData);
        setHistory(hist);
        if (hist.length > 0) setLatestResult(hist[0]);
        const firstConcept = subjs[0]?.topics[0]?.concepts[0]?.id || '';
        setSelectedConceptId(firstConcept);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [studentId]);

  const allConcepts = subjects.flatMap((s) =>
    s.topics.flatMap((t) =>
      t.concepts.map((c) => ({ ...c, subjectName: s.name, topicName: t.name }))
    )
  );

  const selectedConceptObj = allConcepts.find((c) => c.id === selectedConceptId);

  const handleSubmitAudio = async (blob: Blob) => {
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('student_id', studentId);
      fd.append('concept_id', selectedConceptId);
      fd.append('prompt_text', promptText);
      fd.append('audio', blob, 'recording.webm');
      const res = await apiClient.evaluateVoiceOrText(fd);
      setLatestResult(res);
      setHistory((prev) => [res, ...prev]);
      await refreshUser();
      showToast('Voice explanation evaluated (+20 XP)', { variant: 'success' });
    } catch (err: any) {
      setError(err?.message || 'Failed to evaluate voice recording.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitText = async (text: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('student_id', studentId);
      fd.append('concept_id', selectedConceptId);
      fd.append('prompt_text', promptText);
      fd.append('typed_response', text);
      const res = await apiClient.evaluateVoiceOrText(fd);
      setLatestResult(res);
      setHistory((prev) => [res, ...prev]);
      await refreshUser();
      showToast('Explanation evaluated (+20 XP)', { variant: 'success' });
    } catch (err: any) {
      setError(err?.message || 'Failed to evaluate explanation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={2} rows={3} />;
  }

  const academicPct = latestResult ? Math.round(latestResult.academic_score * 100) : 0;
  const commPct = latestResult ? Math.round(latestResult.communication_score * 100) : 0;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Dual-Channel Evaluation Studio
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Voice Practice Studio
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Explain concepts in your own words via microphone or text. PrayasNex evaluates your academic understanding and your communication clarity completely independently.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Studio Recorder */}
        <div className="lg:col-span-7 space-y-6">
          <DashboardCard
            title="Explain a Concept"
            subtitle="Choose a concept and record or type your explanation"
          >
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {allConcepts.length === 0 && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs text-[var(--pn-text-secondary)]">
                    You don&apos;t have any concepts yet. Create a subject and concept in <strong>My Learning</strong> first so we can grade your explanation against it.
                  </div>
                )}
                <div>
                  <label htmlFor="vp-concept" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                    Target Concept
                  </label>
                  <select
                    id="vp-concept"
                    value={selectedConceptId}
                    onChange={(e) => setSelectedConceptId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
                  >
                    {allConcepts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.topicName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="vp-prompt" className="block text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mb-1.5">
                    Reflection Prompt
                  </label>
                  <input
                    id="vp-prompt"
                    type="text"
                    value={promptText}
                    onChange={(e) => setPromptText(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
                  />
                </div>
              </div>

              {selectedConceptObj?.description && (
                <div className="p-3.5 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/15 text-xs text-[var(--pn-navy)] dark:text-[#E2E8F0]">
                  <span className="font-semibold">Concept focus: </span>
                  {selectedConceptObj.description}
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl bg-[#FFF0E6] dark:bg-[#38261E] border border-[#E45D5D]/35 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <AudioRecorder
                voiceConsentGiven={prefs?.voice_consent_given ?? true}
                preferTypingFallback={prefs?.prefer_typing_fallback ?? false}
                submitting={submitting}
                onSubmitAudio={handleSubmitAudio}
                onSubmitText={handleSubmitText}
                onError={(msg) => setError(msg)}
              />
            </div>
          </DashboardCard>

          {/* Past Voice Submissions */}
          <DashboardCard
            title="Previous Submissions"
            subtitle={`${history.length} evaluated response${history.length === 1 ? '' : 's'}`}
          >
            {history.length === 0 ? (
              <EmptyState
                bookAccent={false}
                icon={<Mic className="w-5 h-5" />}
                title="No voice or text explanations yet"
                description="Submit your first explanation above to see decoupled academic and communication feedback."
              />
            ) : (
              <div className="space-y-2.5">
                {history.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLatestResult(item)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      latestResult?.id === item.id
                        ? 'bg-[var(--pn-sky)] border-[#3B82F6]/40'
                        : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] hover:bg-[var(--pn-sky)]/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                        {allConcepts.find((c) => c.id === item.concept_id)?.name || item.concept_id}
                      </div>
                      <p className="text-[11px] text-[var(--pn-text-secondary)] truncate mt-0.5">
                        &ldquo;{item.transcript || '(empty transcript)'}&rdquo;
                      </p>
                    </div>
                    <div className="text-right text-[11px] tabular-nums shrink-0 space-y-0.5">
                      <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                        {item.abstained ? 'Review Pending' : `Acad: ${Math.round(item.academic_score * 100)}%`}
                      </div>
                      <div className="text-[var(--pn-text-secondary)]">
                        Comm: {Math.round(item.communication_score * 100)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>

        {/* Right: Decoupled Evaluation Results */}
        <div className="lg:col-span-5 space-y-6">
          {latestResult ? (
            <>
              {/* Low-Confidence Abstention / Teacher Review State */}
              {(latestResult.abstained || latestResult.needs_human_review) && (
                <div className="rounded-2xl border border-[#E5A13B]/40 bg-[var(--pn-peach)] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#9A5B00] dark:text-[#FBBF24]">
                    <ShieldAlert className="w-5 h-5 shrink-0" />
                    <span>
                      {latestResult.abstained
                        ? 'Abstained — Teacher Review Requested'
                        : 'Flagged for Teacher Review'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--pn-text)] leading-relaxed">
                    Speech recognition confidence was{' '}
                    <strong className="tabular-nums">{Math.round(latestResult.asr_confidence * 100)}%</strong>.
                    Your academic mastery was <strong>not penalized</strong>, and this submission has been routed for instructor review.
                  </p>
                </div>
              )}

              {latestResult.teacher_override_academic !== null &&
                latestResult.teacher_override_academic !== undefined && (
                  <div className="rounded-2xl border border-[#16A36A]/35 bg-[var(--pn-mint)] p-4 space-y-1 text-xs">
                    <div className="font-bold text-[#12784E] dark:text-[#4ADE80] flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4" />
                      <span>
                        Instructor Reviewed · Academic Score: {Math.round(latestResult.teacher_override_academic * 100)}%
                      </span>
                    </div>
                    {latestResult.teacher_notes && (
                      <p className="text-[var(--pn-text)]">{latestResult.teacher_notes}</p>
                    )}
                  </div>
                )}

              {/* A. Independent Academic Understanding */}
              <DashboardCard
                title="A. Academic Understanding"
                subtitle="Evaluated independently of grammar or speech fluency"
                tone="sky"
              >
                <div className="space-y-4">
                  <ProgressCard
                    title="Conceptual & Keyword Mastery"
                    subtitle={`ASR Confidence: ${Math.round(latestResult.asr_confidence * 100)}%`}
                    percent={latestResult.abstained ? 0 : academicPct}
                    barColor={academicPct >= 75 ? 'green' : academicPct >= 45 ? 'blue' : 'amber'}
                    rightLabel={latestResult.abstained ? 'Abstained' : `${academicPct}%`}
                  />

                  <div className="p-3.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] space-y-1.5 text-xs">
                    <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#3B82F6]" />
                      <span>Understanding Feedback</span>
                    </div>
                    <p className="text-[var(--pn-text-secondary)] leading-relaxed">
                      {latestResult.semantic_feedback}
                    </p>
                  </div>

                  {latestResult.transcript && (
                    <div className="p-3 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-xs">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)] mb-1">
                        Transcript
                      </div>
                      <p className="text-[var(--pn-text)] italic">&ldquo;{latestResult.transcript}&rdquo;</p>
                    </div>
                  )}
                </div>
              </DashboardCard>

              {/* B. Independent Communication Clarity */}
              <DashboardCard
                title="B. Communication Clarity"
                subtitle="Language delivery, grammar, fluency, and structure"
                tone="lavender"
              >
                <div className="space-y-4">
                  <ProgressCard
                    title="Overall Communication Score"
                    percent={commPct}
                    barColor="blue"
                    rightLabel={`${commPct}%`}
                  />

                  {Object.keys(latestResult.grammar_metrics || {}).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {Object.entries(latestResult.grammar_metrics).map(([metric, val]) => (
                        <div
                          key={metric}
                          className="p-2.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-xs tabular-nums"
                        >
                          <div className="capitalize text-[11px] text-[var(--pn-text-secondary)]">
                            {metric}
                          </div>
                          <div className="text-sm font-bold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mt-0.5">
                            {Math.round(val * 100)}%
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {latestResult.grammar_errors && latestResult.grammar_errors.length > 0 ? (
                    <div className="p-3.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] space-y-2 text-xs">
                      <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-[#6D28D9]" />
                        <span>Communication Suggestions</span>
                      </div>
                      <ul className="space-y-1.5 text-[var(--pn-text-secondary)]">
                        {latestResult.grammar_errors.map((ge, idx) => (
                          <li key={idx}>
                            <strong className="text-[var(--pn-text)]">{ge.detail}</strong> — {ge.suggestion}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-xs text-[#16A36A] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Clear phrasing with no grammar or filler-word issues detected.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <PrimaryButton size="sm" onClick={() => onStartTest(latestResult.concept_id)}>
                      Practice Quiz
                    </PrimaryButton>
                    <SecondaryButton
                      size="sm"
                      leftIcon={<BookOpen className="w-3.5 h-3.5" />}
                      onClick={() => onSelectConcept(latestResult.concept_id)}
                    >
                      Read Study Guide
                    </SecondaryButton>
                  </div>
                </div>
              </DashboardCard>
            </>
          ) : (
            <EmptyState
              title="Ready when you are"
              description="Record a spoken explanation or type your understanding on the left. Academic mastery and communication clarity will be scored separately here."
            />
          )}
        </div>
      </div>
    </div>
  );
};
