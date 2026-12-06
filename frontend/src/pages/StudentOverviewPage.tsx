import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  DueReviewItem,
  GamificationProfile,
  RetestItem,
  StudentDashboard,
  SubjectDetail,
  TeacherSuggestionItem,
} from '../types';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { DashboardCard, MetricCard, ProgressCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { RecommendationCard } from '../components/ui/RecommendationCard';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';
import { AchievementCard } from '../components/ui/AchievementCard';
import { GenerateSubjectModal } from '../components/GenerateSubjectModal';
import { SubjectCatalogModal } from '../components/SubjectCatalogModal';
import type { StudentNavTab } from '../components/Sidebar';

interface StudentOverviewPageProps {
  onSelectConcept: (conceptId: string) => void;
  onStartTest: (conceptId: string) => void;
  onNavigateTab: (tab: StudentNavTab) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const StudentOverviewPage: React.FC<StudentOverviewPageProps> = ({
  onSelectConcept,
  onStartTest,
  onNavigateTab,
}) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [gamification, setGamification] = useState<GamificationProfile | null>(null);
  const [suggestions, setSuggestions] = useState<TeacherSuggestionItem[]>([]);
  const [dueReviews, setDueReviews] = useState<DueReviewItem[]>([]);
  const [retests, setRetests] = useState<RetestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [teacherBannerDismissed, setTeacherBannerDismissed] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dash, subjs, gam, sugs, due, ret] = await Promise.all([
        apiClient.getDashboard(studentId),
        apiClient.getMySubjects().catch(() => []),
        apiClient.getGamification(studentId).catch(() => null),
        apiClient.getStudentSuggestions(studentId).catch(() => []),
        apiClient.getDueReviews(studentId).catch(() => []),
        apiClient.getRetestHistory(studentId).catch(() => []),
      ]);
      setDashboard(dash);
      setSubjects(subjs);
      setGamification(gam);
      setSuggestions(sugs);
      setDueReviews(due);
      setRetests(ret);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [studentId]);

  const curriculumStats = useMemo(() => {
    let totalConcepts = 0;
    let strongCount = 0;
    let developingCount = 0;
    let weakCount = 0;
    let notAttemptedCount = 0;
    let currentContext: { subjectName: string; topicName: string; conceptName: string; status: string; conceptId: string } | null = null;

    const targetConceptId = dashboard?.active_recommendation?.concept_id;

    subjects.forEach((subj) => {
      subj.topics.forEach((topic) => {
        topic.concepts.forEach((c) => {
          totalConcepts += 1;
          if (c.student_status === 'strong') strongCount += 1;
          else if (c.student_status === 'needs_practice') developingCount += 1;
          else if (c.student_status === 'weak') weakCount += 1;
          else notAttemptedCount += 1;

          if (!currentContext && targetConceptId && c.id === targetConceptId) {
            currentContext = {
              subjectName: subj.name,
              topicName: topic.name,
              conceptName: c.name,
              status: c.student_status,
              conceptId: c.id,
            };
          }
        });
      });
    });

    if (!currentContext && subjects[0]?.topics[0]?.concepts[0]) {
      const s = subjects[0];
      const t = s.topics[0];
      const c = t.concepts[0];
      currentContext = {
        subjectName: s.name,
        topicName: t.name,
        conceptName: c.name,
        status: c.student_status,
        conceptId: c.id,
      };
    }

    return {
      totalConcepts,
      strongCount,
      developingCount,
      weakCount,
      notAttemptedCount,
      currentContext,
    };
  }, [subjects, dashboard?.active_recommendation?.concept_id]);

  const recentActivities = useMemo(() => {
    if (!dashboard) return [];
    const items: { id: string; title: string; detail: string; timestamp: string; conceptId: string; type: 'progress' | 'retest' }[] = [];

    dashboard.all_progress
      .filter((p) => p.attempts_count > 0 && p.last_updated)
      .forEach((p) => {
        const pct = Math.round(p.mastery_score > 1 ? p.mastery_score : p.mastery_score * 100);
        items.push({
          id: `prog-${p.concept_id}`,
          title: p.concept_name,
          detail: `${p.correct_count}/${p.attempts_count} correct · ${pct}% mastery`,
          timestamp: p.last_updated!,
          conceptId: p.concept_id,
          type: 'progress',
        });
      });

    retests.forEach((r) => {
      if (r.created_at) {
        const deltaPct = Math.round(r.delta_score * 100);
        items.push({
          id: `ret-${r.id}`,
          title: `Retest: ${r.concept_name}`,
          detail: `${Math.round(r.baseline_score * 100)}% → ${Math.round(r.new_score * 100)}% (${deltaPct >= 0 ? '+' : ''}${deltaPct}%)`,
          timestamp: r.created_at,
          conceptId: r.concept_id,
          type: 'retest',
        });
      }
    });

    return items
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 5);
  }, [dashboard, retests]);

  if (loading) {
    return <LoadingSkeleton cards={5} rows={3} />;
  }

  if (error || !dashboard) {
    return (
      <EmptyState
        title="Unable to load your overview"
        description={error || 'Please check your connection and try again.'}
        action={<PrimaryButton onClick={loadData}>Retry</PrimaryButton>}
      />
    );
  }

  const overallMasteryPct = Math.min(
    100,
    Math.max(0, Math.round(dashboard.overall_mastery > 1 ? dashboard.overall_mastery : dashboard.overall_mastery * 100))
  );
  const xpValue = gamification?.xp ?? 0;
  const levelValue = gamification?.level ?? 1;
  // For a brand-new student with 0 attempts and 0 XP, streak is 0.
  const streakValue =
    dashboard.total_attempts === 0 && xpValue === 0 ? 0 : gamification?.streak_days ?? 0;

  const pendingSuggestions = suggestions.filter((s) => !s.is_completed);
  const rec = dashboard.active_recommendation;
  const ctx = curriculumStats.currentContext;
  const hasSubjects = dashboard.has_subjects ?? subjects.length > 0;

  const handleCompleteSuggestion = async (suggestionId: string) => {
    try {
      await apiClient.completeSuggestion(suggestionId);
      setSuggestions((prev) =>
        prev.map((x) => (x.id === suggestionId ? { ...x, is_completed: true } : x))
      );
      const updatedGam = await apiClient.getGamification(studentId).catch(() => null);
      if (updatedGam) setGamification(updatedGam);
      await refreshUser();
      showToast('Mentor task completed!', {
        description: '+20 XP awarded to your learning profile.',
        variant: 'success',
      });
    } catch (err: any) {
      showToast('Could not complete guidance', { description: err?.message, variant: 'error' });
    }
  };

  return (
    <div className="space-y-7">
      {/* Header Greeting */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            {getGreeting()}, {dashboard.student_name}
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)]">
            Let&apos;s make today a productive learning day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SecondaryButton size="sm" onClick={() => onNavigateTab('knowledge_map')}>
            Open Knowledge Map
          </SecondaryButton>
          <PrimaryButton
            size="sm"
            onClick={() => (ctx ? onStartTest(ctx.conceptId) : onNavigateTab('learning'))}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Quick Practice
          </PrimaryButton>
        </div>
      </header>

      {/* Dismissible No-Teacher Banner */}
      {dashboard.has_teacher === false && !teacherBannerDismissed && (
        <div className="rounded-2xl border border-[#E7ECF2] bg-[#EAF3FF]/60 dark:bg-[#1E2E47]/60 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-[#243B53] dark:text-[#F1F5F9]">
              Learning independently — want an instructor?
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-300">
              All features work without a teacher, or you can join a classroom anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PrimaryButton size="sm" onClick={() => onNavigateTab('my_rooms')}>
              Join a Room
            </PrimaryButton>
            <button
              type="button"
              onClick={() => onNavigateTab('find_teacher')}
              className="text-xs font-semibold text-[#3B82F6] hover:underline px-2 py-1"
            >
              Find a Teacher
            </button>
            <button
              type="button"
              onClick={() => setTeacherBannerDismissed(true)}
              className="text-xs text-[#64748B] hover:text-[#182230] px-2 py-1"
              aria-label="Dismiss banner"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* A. 5 Overview Metric Cards (Mapped strictly to actual API fields) */}
      <section aria-label="Learning metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          label="Overall Mastery"
          value={`${overallMasteryPct}%`}
          helper={`${dashboard.total_attempts} total attempts`}
          icon={<Target className="w-5 h-5" />}
          tone="sky"
          onClick={() => onNavigateTab('learning')}
        />
        <MetricCard
          label="Concepts Mastered"
          value={`${curriculumStats.strongCount}`}
          helper={hasSubjects ? `of ${curriculumStats.totalConcepts} curriculum concepts` : 'Enroll in a subject to begin'}
          icon={<CheckCircle2 className="w-5 h-5 text-[#16A36A]" />}
          tone="mint"
          onClick={() => onNavigateTab('knowledge_map')}
        />
        <MetricCard
          label="Learning Streak"
          value={`${streakValue} ${streakValue === 1 ? 'day' : 'days'}`}
          helper={streakValue === 0 ? 'Complete a quiz to start' : 'Keep your momentum going'}
          icon={<Flame className="w-5 h-5 text-[#E5A13B]" />}
          tone="peach"
          onClick={() => onNavigateTab('achievements')}
        />
        <MetricCard
          label="Total XP"
          value={`${xpValue} XP`}
          helper={
            gamification
              ? `${gamification.xp_into_level}/${gamification.xp_for_next_level} to next level`
              : undefined
          }
          icon={<Zap className="w-5 h-5" />}
          tone="lavender"
          onClick={() => onNavigateTab('achievements')}
        />
        <MetricCard
          label="Current Level"
          value={`Level ${levelValue}`}
          helper={`${gamification?.mistakes_learned_from ?? 0} mistakes fixed`}
          icon={<Award className="w-5 h-5" />}
          tone="white"
          onClick={() => onNavigateTab('achievements')}
        />
      </section>

      {/* B. Onboarding Welcome Card when no subjects, else Continue Learning + Recommended Next Steps */}
      {!hasSubjects ? (
        <DashboardCard
          title="What do you want to learn?"
          subtitle="Your learning workspace starts clean. Generate a personalized curriculum with AI or enroll from the catalog."
          tone="cream"
        >
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <PrimaryButton
              onClick={() => setShowAiModal(true)}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate Subject with AI
            </PrimaryButton>
            <SecondaryButton
              onClick={() => setShowCatalogModal(true)}
              leftIcon={<BookOpen className="w-4 h-4" />}
            >
              Browse Catalog
            </SecondaryButton>
          </div>
        </DashboardCard>
      ) : (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Continue Learning Card */}
          <DashboardCard
            title="Continue Learning"
            subtitle="Pick up directly from your active curriculum path"
            tone="cream"
            hoverable
          >
            {(dashboard?.total_attempts || 0) > 0 && ctx ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--pn-text-secondary)]">
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--pn-surface)] border border-[var(--pn-border)] font-medium text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                      {ctx.subjectName}
                    </span>
                    <span>/</span>
                    <span className="font-medium">{ctx.topicName}</span>
                  </div>
                  <MasteryBadge status={ctx.status} />
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-medium uppercase tracking-wider text-[var(--pn-text-secondary)]">
                    Recommended Concept
                  </div>
                  <h2 className="text-xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                    {ctx.conceptName}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <PrimaryButton
                    onClick={() => onSelectConcept(ctx.conceptId)}
                    leftIcon={<BookOpen className="w-4 h-4" />}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    Continue
                  </PrimaryButton>
                  <SecondaryButton onClick={() => onStartTest(ctx.conceptId)}>
                    Take Assessment
                  </SecondaryButton>
                </div>
              </div>
            ) : (
              <EmptyState
                title="Choose a subject to begin"
                description="You don't have any learning history yet. Browse subjects, generate your own course, or start a baseline diagnostic."
                action={<PrimaryButton onClick={() => onNavigateTab('learning')}>Browse Curriculum</PrimaryButton>}
              />
            )}
          </DashboardCard>

          {/* Recommended Next Steps */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                Recommended Next Steps
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('learning')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline"
              >
                Explore all concepts
              </button>
            </div>

            {rec ? (
              <RecommendationCard
                recommendation={rec}
                onStudy={onSelectConcept}
                onPractice={onStartTest}
              />
            ) : (
              <EmptyState
                title="Start your first assessment"
                description="Once you complete a practice check or diagnostic, adaptive next steps will appear here."
                action={<PrimaryButton onClick={() => onNavigateTab('learning')}>Browse Curriculum</PrimaryButton>}
              />
            )}
          </div>
        </div>

        {/* Right Column: Your Learning Progress + Mentor Guidance */}
        <div className="lg:col-span-5 space-y-6">
          {/* C. Your Learning Progress */}
          <DashboardCard
            title="Your Learning Progress"
            subtitle="Concept mastery breakdown across your curriculum"
            action={
              <button
                type="button"
                onClick={() => onNavigateTab('knowledge_map')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline"
              >
                Knowledge Map
              </button>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="p-3 rounded-xl bg-[var(--pn-mint)] border border-[#16A36A]/20">
                  <div className="text-[var(--pn-text-secondary)]">Strong</div>
                  <div className="text-lg font-bold text-[#12784E] dark:text-[#4ADE80] mt-0.5">
                    {curriculumStats.strongCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/20">
                  <div className="text-[var(--pn-text-secondary)]">Developing</div>
                  <div className="text-lg font-bold text-[#1D4ED8] dark:text-[#7CAEFF] mt-0.5">
                    {curriculumStats.developingCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--pn-peach)] border border-[#E5A13B]/25">
                  <div className="text-[var(--pn-text-secondary)]">Weak</div>
                  <div className="text-lg font-bold text-[#B45309] dark:text-[#FBBF24] mt-0.5">
                    {curriculumStats.weakCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]">
                  <div className="text-[var(--pn-text-secondary)]">Not Attempted</div>
                  <div className="text-lg font-bold text-[var(--pn-navy)] dark:text-[var(--pn-text)] mt-0.5">
                    {curriculumStats.notAttemptedCount}
                  </div>
                </div>
              </div>

              {/* Clean segmented distribution bar */}
              {curriculumStats.totalConcepts > 0 && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[var(--pn-text-secondary)] tabular-nums">
                    <span>Curriculum Coverage</span>
                    <span>
                      {curriculumStats.totalConcepts - curriculumStats.notAttemptedCount} / {curriculumStats.totalConcepts} started
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[var(--pn-surface-subtle)] overflow-hidden flex">
                    {curriculumStats.strongCount > 0 && (
                      <div
                        className="bg-[#16A36A] h-full"
                        style={{ width: `${(curriculumStats.strongCount / curriculumStats.totalConcepts) * 100}%` }}
                      />
                    )}
                    {curriculumStats.developingCount > 0 && (
                      <div
                        className="bg-[#3B82F6] h-full"
                        style={{ width: `${(curriculumStats.developingCount / curriculumStats.totalConcepts) * 100}%` }}
                      />
                    )}
                    {curriculumStats.weakCount > 0 && (
                      <div
                        className="bg-[#E5A13B] h-full"
                        style={{ width: `${(curriculumStats.weakCount / curriculumStats.totalConcepts) * 100}%` }}
                      />
                    )}
                  </div>
                </div>
              )}

              {retests.length > 0 && (
                <div className="pt-3 border-t border-[var(--pn-border)] space-y-2">
                  <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-[#16A36A]" />
                    <span>Progress Over Time (Retests)</span>
                  </div>
                  <div className="space-y-1.5">
                    {retests.slice(0, 3).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[var(--pn-surface-subtle)] tabular-nums"
                      >
                        <span className="truncate font-medium text-[var(--pn-text)]">{r.concept_name}</span>
                        <span className={r.delta_score >= 0 ? 'text-[#16A36A] font-semibold' : 'text-[#E45D5D] font-semibold'}>
                          {Math.round(r.baseline_score * 100)}% → {Math.round(r.new_score * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </DashboardCard>

          {/* Mentor Guidance Card */}
          <DashboardCard
            title="Teacher Guidance"
            subtitle="Targeted recommendations from your assigned mentor"
            action={
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                className="text-xs font-semibold text-[#3B82F6] hover:underline"
              >
                Mentor Settings
              </button>
            }
          >
            {pendingSuggestions.length === 0 ? (
              <p className="text-xs text-[var(--pn-text-secondary)]">
                No pending mentor recommendations right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingSuggestions.slice(0, 3).map((sg) => (
                  <div
                    key={sg.id}
                    className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                        {sg.concept_name}
                      </span>
                      <span className="text-[11px] text-[var(--pn-text-secondary)]">{sg.teacher_name}</span>
                    </div>
                    <p className="text-[var(--pn-text-secondary)] leading-relaxed">{sg.message}</p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectConcept(sg.concept_id)}
                        className="font-semibold text-[#3B82F6] hover:underline"
                      >
                        Open Concept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteSuggestion(sg.id)}
                        className="inline-flex items-center gap-1 font-medium text-[#16A36A] hover:underline"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Done (+20 XP)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DashboardCard>
        </div>
      </section>
      )}

      {/* E. Recent Activity + F. Revision Reminder + G. Achievements */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Activity */}
        <DashboardCard
          title="Recent Activity"
          subtitle="Your latest recorded attempts and retests"
          className="lg:col-span-4"
        >
          {recentActivities.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<Activity className="w-5 h-5" />}
              title="No activity yet"
              description="Your quiz attempts, retest gains, and study milestones will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {recentActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectConcept(act.conceptId)}
                  className="w-full text-left p-3 rounded-xl bg-[var(--pn-surface-subtle)] hover:bg-[var(--pn-sky)]/50 border border-[var(--pn-border)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                      {act.title}
                    </div>
                    <div className="text-[11px] text-[var(--pn-text-secondary)] tabular-nums mt-0.5">
                      {act.detail}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--pn-text-secondary)] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </DashboardCard>

        {/* F. Revision Reminder */}
        <DashboardCard
          title="Revision Reminder"
          subtitle="Concepts due for spaced repetition"
          className="lg:col-span-4"
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('smart_revision')}
              className="text-xs font-semibold text-[#3B82F6] hover:underline"
            >
              Open Smart Revision
            </button>
          }
        >
          {dueReviews.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<CalendarClock className="w-5 h-5" />}
              title="No reviews due right now"
              description="Concepts you practice are scheduled automatically for spaced repetition."
            />
          ) : (
            <div className="space-y-2.5">
              {dueReviews.slice(0, 4).map((item) => (
                <div
                  key={item.concept_id}
                  className="p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                      {item.concept_name}
                    </div>
                    <div className="text-[11px] text-[var(--pn-text-secondary)] tabular-nums">
                      {Math.round(item.mastery * 100)}% mastery · {item.review_interval_days}d interval
                    </div>
                  </div>
                  <PrimaryButton size="sm" onClick={() => onStartTest(item.concept_id)}>
                    Review
                  </PrimaryButton>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        {/* G. Achievements */}
        <DashboardCard
          title="Achievements"
          subtitle="XP progress & earned milestones"
          className="lg:col-span-4"
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('achievements')}
              className="text-xs font-semibold text-[#3B82F6] hover:underline"
            >
              View All
            </button>
          }
        >
          {gamification ? (
            <div className="space-y-4">
              <ProgressCard
                title={`Level ${gamification.level}`}
                subtitle={`${gamification.xp} Total XP`}
                percent={(gamification.xp_into_level / Math.max(1, gamification.xp_for_next_level)) * 100}
                rightLabel={`${gamification.xp_into_level} / ${gamification.xp_for_next_level} XP`}
              />
              <div className="space-y-2">
                {gamification.badges.slice(0, 2).map((badge) => (
                  <AchievementCard key={badge.id} badge={badge} />
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              bookAccent={false}
              icon={<Layers className="w-5 h-5" />}
              title="Start earning milestones"
              description="Practice concepts and resolve mistakes to earn XP and badges."
            />
          )}
        </DashboardCard>
      </section>

      <GenerateSubjectModal
        open={showAiModal}
        onClose={() => setShowAiModal(false)}
        onSuccess={async () => {
          setShowAiModal(false);
          await loadData();
          showToast('Subject created and added to your learning!', { variant: 'success' });
          onNavigateTab('learning');
        }}
      />

      <SubjectCatalogModal
        open={showCatalogModal}
        onClose={() => setShowCatalogModal(false)}
        onEnrolled={async () => {
          await loadData();
          showToast('Enrolled in subject!', { variant: 'success' });
        }}
      />
    </div>
  );
};
