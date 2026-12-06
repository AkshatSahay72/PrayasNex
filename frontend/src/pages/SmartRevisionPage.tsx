import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ConceptProgressItem, DueReviewItem, RetestItem } from '../types';
import { DashboardCard, MetricCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface SmartRevisionPageProps {
  onStartTest: (conceptId: string) => void;
  onSelectConcept: (conceptId: string) => void;
}

export const SmartRevisionPage: React.FC<SmartRevisionPageProps> = ({
  onStartTest,
  onSelectConcept,
}) => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [dueReviews, setDueReviews] = useState<DueReviewItem[]>([]);
  const [progress, setProgress] = useState<ConceptProgressItem[]>([]);
  const [retests, setRetests] = useState<RetestItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [due, prog, ret] = await Promise.all([
          apiClient.getDueReviews(studentId).catch(() => []),
          apiClient.getStudentProgress(studentId).catch(() => []),
          apiClient.getRetestHistory(studentId).catch(() => []),
        ]);
        if (!active) return;
        setDueReviews(due);
        setProgress(prog);
        setRetests(ret);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [studentId]);

  const { overdue, dueToday, upcoming } = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const overdueList: DueReviewItem[] = [];
    const dueTodayList: DueReviewItem[] = [];
    const dueIds = new Set<string>();

    dueReviews.forEach((item) => {
      dueIds.add(item.concept_id);
      if (item.next_review_at) {
        const dt = new Date(item.next_review_at);
        if (dt.getTime() < startOfToday.getTime()) {
          overdueList.push(item);
        } else {
          dueTodayList.push(item);
        }
      } else {
        dueTodayList.push(item);
      }
    });

    const upcomingList = progress.filter(
      (p) => p.attempts_count > 0 && !dueIds.has(p.concept_id)
    );

    return { overdue: overdueList, dueToday: dueTodayList, upcoming: upcomingList };
  }, [dueReviews, progress]);

  if (loading) {
    return <LoadingSkeleton cards={4} rows={3} />;
  }

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Backend-Scheduled Spaced Repetition
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Smart Revision
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Review concepts at the optimal interval using your backend spaced-repetition schedule (`next_review_at`) to lock in long-term retention.
        </p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Overdue"
          value={overdue.length}
          helper="Past scheduled review date"
          icon={<Clock className="w-5 h-5 text-[#E45D5D]" />}
          tone="peach"
        />
        <MetricCard
          label="Due Today"
          value={dueToday.length}
          helper="Ready for quick recall"
          icon={<CalendarClock className="w-5 h-5" />}
          tone="sky"
        />
        <MetricCard
          label="Upcoming Reviews"
          value={upcoming.length}
          helper="Practiced & scheduled later"
          icon={<Sparkles className="w-5 h-5" />}
          tone="lavender"
        />
        <MetricCard
          label="Completed Reviews"
          value={retests.length}
          helper="Recorded retest sessions"
          icon={<CheckCircle2 className="w-5 h-5 text-[#16A36A]" />}
          tone="mint"
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Due Today & Overdue */}
        <div className="lg:col-span-7 space-y-6">
          <DashboardCard
            title="Due Today & Overdue"
            subtitle="Concepts ready for delayed retention check"
          >
            {overdue.length === 0 && dueToday.length === 0 ? (
              <EmptyState
                title="No concepts due for revision right now"
                description="Once you complete assessments, the backend automatically schedules your next review date (`next_review_at`)."
              />
            ) : (
              <div className="space-y-3">
                {[...overdue.map((x) => ({ ...x, isOverdue: true })), ...dueToday.map((x) => ({ ...x, isOverdue: false }))].map(
                  (item) => (
                    <div
                      key={item.concept_id}
                      className="p-4 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                            {item.concept_name}
                          </span>
                          <MasteryBadge status={item.status} mastery={item.mastery} />
                          {item.isOverdue && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF0E6] text-[#B91C1C] border border-[#E45D5D]/30">
                              Overdue
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--pn-text-secondary)] tabular-nums">
                          {item.next_review_at
                            ? `Scheduled review: ${new Date(item.next_review_at).toLocaleDateString()}`
                            : 'Scheduled immediately based on current mastery'}{' '}
                          · Interval: {item.review_interval_days}d
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <SecondaryButton size="sm" onClick={() => onSelectConcept(item.concept_id)}>
                          Notes
                        </SecondaryButton>
                        <PrimaryButton size="sm" onClick={() => onStartTest(item.concept_id)}>
                          Review Now
                        </PrimaryButton>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </DashboardCard>

          <DashboardCard
            title="Upcoming Concepts in Rotation"
            subtitle="Concepts you have practiced that are not yet due"
          >
            {upcoming.length === 0 ? (
              <p className="text-xs text-[var(--pn-text-secondary)]">
                No upcoming scheduled reviews yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcoming.map((item) => {
                  const pct = Math.round(item.mastery_score > 1 ? item.mastery_score : item.mastery_score * 100);
                  return (
                    <div
                      key={item.concept_id}
                      className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                          {item.concept_name}
                        </div>
                        <div className="text-[var(--pn-text-secondary)] tabular-nums mt-0.5">
                          Current mastery: {pct}%
                          {item.last_updated ? ` · Last practiced ${new Date(item.last_updated).toLocaleDateString()}` : ''}
                        </div>
                      </div>
                      <MasteryBadge status={item.status} />
                    </div>
                  );
                })}
              </div>
            )}
          </DashboardCard>
        </div>

        {/* Right: Completed Reviews */}
        <div className="lg:col-span-5">
          <DashboardCard
            title="Completed Reviews"
            subtitle="Retest mastery gains over time"
          >
            {retests.length === 0 ? (
              <EmptyState
                bookAccent={false}
                icon={<CheckCircle2 className="w-5 h-5" />}
                title="No completed reviews yet"
                description="Retake any concept assessment to record your baseline-to-new mastery gain."
              />
            ) : (
              <div className="space-y-2.5">
                {retests.map((r) => {
                  const delta = Math.round(r.delta_score * 100);
                  return (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between gap-3 text-xs tabular-nums"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                          {r.concept_name}
                        </div>
                        {r.created_at && (
                          <div className="text-[11px] text-[var(--pn-text-secondary)]">
                            {new Date(r.created_at).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold text-[var(--pn-text)]">
                          {Math.round(r.baseline_score * 100)}% → {Math.round(r.new_score * 100)}%
                        </div>
                        <div className={delta >= 0 ? 'text-[#16A36A] font-bold' : 'text-[#E45D5D] font-bold'}>
                          {delta >= 0 ? `+${delta}%` : `${delta}%`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </DashboardCard>
        </div>
      </div>
    </div>
  );
};
