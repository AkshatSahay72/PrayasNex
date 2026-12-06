import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { GamificationProfile, MistakeItem, SubjectDetail } from '../types';
import { DashboardCard, MetricCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface MistakeBankPageProps {
  onStartTest: (conceptId: string) => void;
  onSelectConcept: (conceptId: string) => void;
}

export const MistakeBankPage: React.FC<MistakeBankPageProps> = ({
  onStartTest,
  onSelectConcept,
}) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [gamification, setGamification] = useState<GamificationProfile | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [conceptFilter, setConceptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [mList, subjs, gam] = await Promise.all([
        apiClient.getMistakes(studentId, true).catch(() => []),
        apiClient.getSubjects(studentId).catch(() => []),
        apiClient.getGamification(studentId).catch(() => null),
      ]);
      setMistakes(mList);
      setSubjects(subjs);
      setGamification(gam);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [studentId]);

  const conceptMetaMap = useMemo(() => {
    const map = new Map<string, { subjectId: string; subjectName: string; topicId: string; topicName: string }>();
    subjects.forEach((s) => {
      s.topics.forEach((t) => {
        t.concepts.forEach((c) => {
          map.set(c.id, { subjectId: s.id, subjectName: s.name, topicId: t.id, topicName: t.name });
        });
      });
    });
    return map;
  }, [subjects]);

  const availableTopics = useMemo(() => {
    return subjects
      .filter((s) => subjectFilter === 'all' || s.id === subjectFilter)
      .flatMap((s) => s.topics);
  }, [subjects, subjectFilter]);

  const availableConcepts = useMemo(() => {
    return availableTopics
      .filter((t) => topicFilter === 'all' || t.id === topicFilter)
      .flatMap((t) => t.concepts);
  }, [availableTopics, topicFilter]);

  const filteredMistakes = useMemo(() => {
    return mistakes.filter((m) => {
      if (statusFilter === 'active' && m.resolved) return false;
      if (statusFilter === 'resolved' && !m.resolved) return false;
      const meta = conceptMetaMap.get(m.concept_id);
      if (subjectFilter !== 'all' && meta?.subjectId !== subjectFilter) return false;
      if (topicFilter !== 'all' && meta?.topicId !== topicFilter) return false;
      if (conceptFilter !== 'all' && m.concept_id !== conceptFilter) return false;
      return true;
    });
  }, [mistakes, statusFilter, subjectFilter, topicFilter, conceptFilter, conceptMetaMap]);

  const handleResolve = async (mistakeId: string) => {
    setResolvingId(mistakeId);
    try {
      await apiClient.resolveMistake(mistakeId);
      setMistakes((prev) => prev.map((m) => (m.id === mistakeId ? { ...m, resolved: true } : m)));
      const gam = await apiClient.getGamification(studentId).catch(() => null);
      if (gam) setGamification(gam);
      await refreshUser();
      showToast('Comeback XP Earned!', {
        description: '+25 XP awarded for learning from this mistake.',
        variant: 'success',
      });
    } catch (err: any) {
      showToast('Could not resolve mistake', { description: err?.message, variant: 'error' });
    } finally {
      setResolvingId(null);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={3} rows={4} />;
  }

  const activeCount = mistakes.filter((m) => !m.resolved).length;
  const resolvedCount = mistakes.filter((m) => m.resolved).length;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Error Remediation &amp; Comeback XP
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Mistake Bank
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Every incorrect answer or conceptual gap is captured with diagnostic feedback. Review, retest, and earn +25 Comeback XP when you conquer a mistake.
        </p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Active Mistakes"
          value={activeCount}
          helper="Prioritized by recurrence"
          icon={<RotateCcw className="w-5 h-5 text-[#E5A13B]" />}
          tone="peach"
        />
        <MetricCard
          label="Resolved Mistakes"
          value={resolvedCount}
          helper="Turned into mastery"
          icon={<CheckCircle2 className="w-5 h-5 text-[#16A36A]" />}
          tone="mint"
        />
        <MetricCard
          label="Comeback Achievements"
          value={gamification?.mistakes_learned_from ?? 0}
          helper="+25 Comeback XP per fix"
          icon={<Award className="w-5 h-5" />}
          tone="lavender"
        />
      </section>

      {/* Filters */}
      <DashboardCard padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">Subject</label>
            <select
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setTopicFilter('all');
                setConceptFilter('all');
              }}
              className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            >
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">Topic</label>
            <select
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setConceptFilter('all');
              }}
              className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            >
              <option value="all">All Topics</option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">Concept</label>
            <select
              value={conceptFilter}
              onChange={(e) => setConceptFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            >
              <option value="all">All Concepts</option>
              {availableConcepts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">Review Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'active' | 'resolved' | 'all')}
              className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            >
              <option value="active">Needs Review</option>
              <option value="resolved">Resolved</option>
              <option value="all">All Mistakes</option>
            </select>
          </div>
        </div>
      </DashboardCard>

      {filteredMistakes.length === 0 ? (
        <EmptyState
          title="No mistakes in this view"
          description={
            statusFilter === 'active'
              ? 'You have no unresolved mistakes right now. When an assessment or voice response highlights a gap, it will appear here for focused review.'
              : 'Try adjusting your subject, topic, or status filters.'
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredMistakes.map((m) => (
            <DashboardCard key={m.id} hoverable>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {m.concept_name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)] uppercase">
                      {m.source}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-peach)] text-[#B45309] dark:text-[#FBBF24] tabular-nums">
                      x{m.recurrence_count} recurrence
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    {m.created_at && (
                      <span className="text-[var(--pn-text-secondary)] tabular-nums">
                        {new Date(m.created_at).toLocaleDateString()}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        m.resolved
                          ? 'bg-[var(--pn-mint)] text-[#12784E] dark:text-[#4ADE80]'
                          : 'bg-[var(--pn-peach)] text-[#B45309] dark:text-[#FBBF24]'
                      }`}
                    >
                      {m.resolved ? 'Resolved' : 'Needs Review'}
                    </span>
                  </div>
                </div>

                <div className="text-sm font-medium text-[var(--pn-text)]">{m.question_text}</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#FFF0E6]/65 dark:bg-[#38261E] border border-[#E45D5D]/25">
                    <div className="font-semibold text-[#B91C1C] dark:text-[#FCA5A5] mb-1">Your Answer</div>
                    <p className="text-[var(--pn-text)]">{m.submitted_answer}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--pn-mint)]/75 border border-[#16A36A]/25">
                    <div className="font-semibold text-[#12784E] dark:text-[#4ADE80] mb-1">Target Solution</div>
                    <p className="text-[var(--pn-text)]">{m.target_solution}</p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/15 text-xs text-[var(--pn-navy)] dark:text-[#E2E8F0]">
                  <span className="font-semibold">Diagnostic Feedback: </span>
                  {m.diagnostic_feedback}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <PrimaryButton size="sm" onClick={() => onStartTest(m.concept_id)}>
                    Retest Concept
                  </PrimaryButton>
                  <SecondaryButton size="sm" onClick={() => onSelectConcept(m.concept_id)}>
                    Study Concept Notes
                  </SecondaryButton>
                  {!m.resolved && (
                    <SecondaryButton
                      size="sm"
                      loading={resolvingId === m.id}
                      leftIcon={<Sparkles className="w-3.5 h-3.5 text-[#16A36A]" />}
                      onClick={() => handleResolve(m.id)}
                    >
                      Learn from this mistake (+25 Comeback XP)
                    </SecondaryButton>
                  )}
                </div>
              </div>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
};
