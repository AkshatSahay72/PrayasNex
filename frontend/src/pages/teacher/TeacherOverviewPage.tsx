import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  GitBranch,
  Mic,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type {
  ClassBottleneckItem,
  TeacherOverviewData,
  TeacherStudentRow,
} from '../../types';
import type { TeacherNavTab } from '../../components/Sidebar';
import { DashboardCard, MetricCard, ProgressCard } from '../../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

interface TeacherOverviewPageProps {
  onNavigateTab: (tab: TeacherNavTab) => void;
  onInspectStudent: (studentId: string) => void;
}

export const TeacherOverviewPage: React.FC<TeacherOverviewPageProps> = ({
  onNavigateTab,
  onInspectStudent,
}) => {
  const { user } = useAuth();
  const teacherId = user?.id || 'teacher-demo-1';

  const [overview, setOverview] = useState<TeacherOverviewData | null>(null);
  const [students, setStudents] = useState<TeacherStudentRow[]>([]);
  const [bottlenecks, setBottlenecks] = useState<ClassBottleneckItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [ov, stus, bns] = await Promise.all([
        apiClient.getTeacherOverview(),
        apiClient.getTeacherStudents().catch(() => []),
        apiClient.getClassBottlenecks().catch(() => []),
      ]);
      setOverview(ov);
      setStudents(stus);
      setBottlenecks(bns);
    } catch (err: any) {
      setError(err?.message || 'Failed to load teacher overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [teacherId]);

  const stats = useMemo(() => {
    const assigned = students.filter((s) => s.assigned_teacher_id === teacherId);
    const avgClassMastery =
      students.length > 0
        ? Math.round(
            (students.reduce((acc, s) => acc + s.overall_mastery, 0) / students.length) * 100
          )
        : 0;
    const attentionList = students
      .filter((s) => s.weak_concept_count > 0 || s.unresolved_mistakes > 0)
      .sort((a, b) => b.weak_concept_count + b.unresolved_mistakes - (a.weak_concept_count + a.unresolved_mistakes));

    return {
      assignedCount: assigned.length,
      totalStudents: students.length,
      avgClassMastery,
      attentionList,
    };
  }, [students, teacherId]);

  if (loading) {
    return <LoadingSkeleton cards={4} rows={3} />;
  }

  if (error || !overview) {
    return (
      <EmptyState
        title="Unable to load Teacher Overview"
        description={error || 'Please check the backend connection.'}
        action={<PrimaryButton onClick={loadData}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Instructor Command Center
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Welcome, {user?.name || 'Instructor'}
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Monitor student progress, resolve class-wide concept bottlenecks, validate prerequisite weights, and review flagged voice explanations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SecondaryButton
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </SecondaryButton>
          <PrimaryButton
            size="sm"
            onClick={() => onNavigateTab('teacher_broadcast')}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Broadcast Guidance
          </PrimaryButton>
        </div>
      </header>

      {/* Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Assigned / Enrolled Students"
          value={`${stats.assignedCount} / ${stats.totalStudents}`}
          helper={`Avg class mastery: ${stats.avgClassMastery}%`}
          icon={<Users className="w-5 h-5" />}
          tone="sky"
          onClick={() => onNavigateTab('teacher_students')}
        />
        <MetricCard
          label="Flagged Voice Reviews"
          value={overview.metrics.flagged_asr_count}
          helper={`${overview.metrics.total_voice_responses} total voice submissions`}
          icon={<Mic className="w-5 h-5 text-[#E5A13B]" />}
          tone="peach"
          onClick={() => onNavigateTab('teacher_voice_review')}
        />
        <MetricCard
          label="Validated Graph Edges"
          value={`${overview.metrics.validated_edges} / ${overview.metrics.total_edges}`}
          helper={`${overview.metrics.unresolved_mistakes} unresolved class mistakes`}
          icon={<GitBranch className="w-5 h-5 text-[#16A36A]" />}
          tone="mint"
          onClick={() => onNavigateTab('teacher_graph')}
        />
        <MetricCard
          label="Avg Retest Mastery Gain"
          value={`${overview.metrics.average_retest_gain >= 0 ? '+' : ''}${Math.round(
            overview.metrics.average_retest_gain * 100
          )}%`}
          helper={`${overview.metrics.retest_count} recorded retests`}
          icon={<TrendingUp className="w-5 h-5" />}
          tone="lavender"
          onClick={() => onNavigateTab('teacher_exports')}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Common Weak Concepts (Class Bottlenecks) */}
        <DashboardCard
          title="Common Weak Concepts"
          subtitle="Concepts with lowest average mastery across tracked students"
          className="lg:col-span-6"
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('teacher_bottlenecks')}
              className="text-xs font-semibold text-[#3B82F6] hover:underline"
            >
              View All Bottlenecks
            </button>
          }
        >
          {bottlenecks.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<AlertTriangle className="w-5 h-5" />}
              title="No bottleneck data yet"
              description="As students complete assessments, concept bottlenecks will surface here automatically."
            />
          ) : (
            <div className="space-y-3">
              {bottlenecks.slice(0, 4).map((b) => {
                const avgPct = Math.round(b.average_mastery * 100);
                return (
                  <ProgressCard
                    key={b.concept_id}
                    title={b.concept_name}
                    subtitle={`${b.struggling_count} of ${b.students_tracked} students struggling (<70%)`}
                    percent={avgPct}
                    barColor={avgPct < 50 ? 'red' : avgPct < 75 ? 'amber' : 'green'}
                  />
                );
              })}
            </div>
          )}
        </DashboardCard>

        {/* Students Requiring Attention */}
        <DashboardCard
          title="Students Requiring Attention"
          subtitle="Learners with weak concepts or unresolved mistakes"
          className="lg:col-span-6"
          action={
            <button
              type="button"
              onClick={() => onNavigateTab('teacher_students')}
              className="text-xs font-semibold text-[#3B82F6] hover:underline"
            >
              All Students
            </button>
          }
        >
          {stats.attentionList.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<Users className="w-5 h-5" />}
              title="No students flagged right now"
              description="Students with weak mastery or active mistakes will appear here for quick mentorship."
            />
          ) : (
            <div className="space-y-2.5">
              {stats.attentionList.slice(0, 5).map((stu) => (
                <button
                  key={stu.id}
                  type="button"
                  onClick={() => onInspectStudent(stu.id)}
                  className="w-full text-left p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] hover:bg-[var(--pn-sky)]/50 border border-[var(--pn-border)] flex items-center justify-between gap-3 text-xs tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] truncate">
                      {stu.name}
                    </div>
                    <div className="text-[11px] text-[var(--pn-text-secondary)] mt-0.5">
                      Mastery: {Math.round(stu.overall_mastery * 100)}% · {stu.weak_concept_count} weak · {stu.unresolved_mistakes} mistakes
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#3B82F6] shrink-0">
                    Inspect <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>

      {/* Recent Voice Activity */}
      <DashboardCard
        title="Recent Voice Learning Activity"
        subtitle="Latest spoken or typed explanations submitted by students"
        action={
          <button
            type="button"
            onClick={() => onNavigateTab('teacher_voice_review')}
            className="text-xs font-semibold text-[#3B82F6] hover:underline"
          >
            Open Voice Review
          </button>
        }
      >
        {overview.recent_voice_responses.length === 0 ? (
          <p className="text-xs text-[var(--pn-text-secondary)]">No voice submissions recorded yet.</p>
        ) : (
          <div className="space-y-2.5">
            {overview.recent_voice_responses.slice(0, 4).map((v) => (
              <div
                key={v.id}
                className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs tabular-nums"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {v.concept_name}
                    </span>
                    <span className="text-[var(--pn-text-secondary)]">
                      ASR Conf: {Math.round(v.asr_confidence * 100)}%
                    </span>
                    {v.needs_human_review && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--pn-peach)] text-[#B45309]">
                        Needs Review
                      </span>
                    )}
                  </div>
                  <p className="text-[var(--pn-text-secondary)] truncate">
                    &ldquo;{v.transcript || '(empty)'}&rdquo;
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0 font-semibold">
                  <span>Academic: {Math.round(v.academic_score * 100)}%</span>
                  <span className="text-[var(--pn-text-secondary)]">
                    Comm: {Math.round(v.communication_score * 100)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
};
