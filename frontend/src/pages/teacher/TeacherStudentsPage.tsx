import React, { useEffect, useState } from 'react';
import { TrendingUp, UserCheck, Users } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  InspectedStudentDetail,
  KnowledgeGraphData,
  RetestItem,
  RoomSummary,
  TeacherStudentRow,
} from '../../types';
import { DashboardCard, ProgressCard } from '../../components/ui/Cards';
import { MasteryBadge } from '../../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../../components/ui/Buttons';
import { SearchBar } from '../../components/ui/SearchBar';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

interface TeacherStudentsPageProps {
  mode: 'roster' | 'progress';
  selectedStudentId: string | null;
  onSelectStudentId: (id: string) => void;
}

export const TeacherStudentsPage: React.FC<TeacherStudentsPageProps> = ({
  mode,
  selectedStudentId,
  onSelectStudentId,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const teacherId = user?.id || 'teacher-demo-1';

  const [students, setStudents] = useState<TeacherStudentRow[]>([]);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [onlyMyClass, setOnlyMyClass] = useState(false);
  const [search, setSearch] = useState('');
  const [inspected, setInspected] = useState<InspectedStudentDetail | null>(null);
  const [retests, setRetests] = useState<RetestItem[]>([]);
  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);

  const [suggestConceptId, setSuggestConceptId] = useState('');
  const [suggestMessage, setSuggestMessage] = useState('');
  const [suggestPriority, setSuggestPriority] = useState<'normal' | 'high'>('high');
  const [sendingSuggest, setSendingSuggest] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadRoster = async () => {
    try {
      setLoading(true);
      const [stus, g, rms] = await Promise.all([
        apiClient.getTeacherStudents(onlyMyClass ? teacherId : undefined, selectedRoomId || undefined),
        apiClient.getKnowledgeGraph(selectedStudentId || 'demo-student-1').catch(() => null),
        apiClient.getTeacherRooms(false).catch(() => []),
      ]);
      setStudents(stus);
      setGraph(g);
      setRooms(rms);
      if (g && g.nodes.length > 0 && !suggestConceptId) {
        setSuggestConceptId(g.nodes[0].id);
      }

      const targetId =
        selectedStudentId && stus.some((s) => s.id === selectedStudentId)
          ? selectedStudentId
          : stus[0]?.id;

      if (targetId) {
        onSelectStudentId(targetId);
        const [detail, ret] = await Promise.all([
          apiClient.inspectStudent(targetId),
          apiClient.getRetestHistory(targetId).catch(() => []),
        ]);
        setInspected(detail);
        setRetests(ret);
      } else {
        setInspected(null);
        setRetests([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [onlyMyClass, teacherId, selectedRoomId]);

  const handleSelectStudent = async (id: string) => {
    onSelectStudentId(id);
    const [detail, ret] = await Promise.all([
      apiClient.inspectStudent(id),
      apiClient.getRetestHistory(id).catch(() => []),
    ]);
    setInspected(detail);
    setRetests(ret);
  };

  const handleAssignToMyClass = async (studentId: string) => {
    try {
      await apiClient.assignMentor(studentId, teacherId);
      showToast('Student assigned to your class', { variant: 'success' });
      await loadRoster();
    } catch (err: any) {
      showToast('Failed to assign student', { description: err?.message, variant: 'error' });
    }
  };

  const handleSendSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspected || !suggestMessage.trim() || !suggestConceptId) return;
    setSendingSuggest(true);
    try {
      await apiClient.createTeacherSuggestion({
        teacher_id: teacherId,
        student_id: inspected.student.id,
        concept_id: suggestConceptId,
        message: suggestMessage.trim(),
        priority: suggestPriority,
      });
      setSuggestMessage('');
      const detail = await apiClient.inspectStudent(inspected.student.id);
      setInspected(detail);
      showToast(`Guidance sent to ${inspected.student.name}`, { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to send guidance', { description: err?.message, variant: 'error' });
    } finally {
      setSendingSuggest(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={0} rows={4} />;
  }

  const filtered = students.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            {mode === 'progress' ? 'Individual Mastery & History' : 'Student Roster & Inspection'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            {mode === 'progress' ? 'Student Progress' : 'My Students'}
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)]">
            {mode === 'progress'
              ? 'Inspect per-concept Bayesian mastery, retest deltas, and unresolved mistakes for each learner.'
              : 'Browse enrolled students, assign them to your class, and inspect their concept readiness.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search students..."
            className="w-full sm:w-64"
          />
          {rooms.length > 0 && (
            <select
              aria-label="Filter students by room"
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-2 text-xs font-medium text-[var(--pn-text)]"
            >
              <option value="">All rooms</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
          <SecondaryButton
            size="sm"
            onClick={() => setOnlyMyClass((v) => !v)}
            className={onlyMyClass ? 'ring-2 ring-[#3B82F6]' : ''}
          >
            {onlyMyClass ? 'Showing: My Class' : 'Showing: All Students'}
          </SecondaryButton>
        </div>
      </header>

      {filtered.length === 0 ? (
        <EmptyState
          bookAccent={false}
          icon={<Users className="w-6 h-6" />}
          title="No students found"
          description={onlyMyClass ? 'No students are assigned to you yet. Switch to All Students to assign learners.' : 'No registered students match your search.'}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Student List */}
          <div className="lg:col-span-4">
            <DashboardCard title={`Students (${filtered.length})`} padding="sm">
              <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
                {filtered.map((stu) => {
                  const active = inspected?.student.id === stu.id;
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => handleSelectStudent(stu.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all text-xs tabular-nums ${
                        active
                          ? 'bg-[var(--pn-sky)] border-[#3B82F6]/40 shadow-[var(--pn-shadow-sm)]'
                          : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] hover:border-[#3B82F6]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] truncate">
                          {stu.name}
                        </span>
                        <span className="text-[11px] font-semibold text-[#3B82F6]">
                          Lv {stu.level} · {stu.xp} XP
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--pn-text-secondary)] mt-1 flex justify-between">
                        <span>Mastery: {Math.round(stu.overall_mastery * 100)}%</span>
                        <span>{stu.weak_concept_count} weak · {stu.unresolved_mistakes} mistakes</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </DashboardCard>
          </div>

          {/* Inspected Student Profile & Progress */}
          <div className="lg:col-span-8 space-y-6">
            {inspected ? (
              <>
                <DashboardCard>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--pn-border)]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                          {inspected.student.name}
                        </h2>
                        {inspected.student.assigned_teacher_id === teacherId && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-mint)] text-[#12784E]">
                            <UserCheck className="w-3 h-3" /> In My Class
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--pn-text-secondary)] mt-0.5">
                        {inspected.student.email} · Level {inspected.student.level} · {inspected.student.xp} XP
                      </p>
                    </div>

                    {inspected.student.assigned_teacher_id !== teacherId && (
                      <SecondaryButton
                        size="sm"
                        onClick={() => handleAssignToMyClass(inspected.student.id)}
                      >
                        Assign to My Class
                      </SecondaryButton>
                    )}
                  </div>

                  {/* Concept Mastery Grid */}
                  <div className="pt-5 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--pn-text-secondary)]">
                      Individual Concept Mastery
                    </h3>
                    {inspected.concepts.length === 0 ? (
                      <p className="text-xs text-[var(--pn-text-secondary)]">
                        This student has not attempted any concepts yet (0% initial progress).
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {inspected.concepts.map((c) => {
                          const pct = Math.round(c.mastery > 1 ? c.mastery : c.mastery * 100);
                          return (
                            <ProgressCard
                              key={c.concept_id}
                              title={c.concept_name}
                              subtitle={`${c.attempts_count} attempts`}
                              percent={pct}
                              barColor={
                                c.status === 'strong'
                                  ? 'green'
                                  : c.status === 'needs_practice'
                                  ? 'blue'
                                  : 'amber'
                              }
                              footer={<MasteryBadge status={c.status} />}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                </DashboardCard>

                {/* Mistake History & Retest Deltas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <DashboardCard
                    title="Unresolved Mistakes"
                    subtitle={`${inspected.unresolved_mistakes.length} active items`}
                  >
                    {inspected.unresolved_mistakes.length === 0 ? (
                      <p className="text-xs text-[var(--pn-text-secondary)]">No unresolved mistakes.</p>
                    ) : (
                      <div className="space-y-2.5 max-h-60 overflow-y-auto">
                        {inspected.unresolved_mistakes.map((m) => (
                          <div
                            key={m.id}
                            className="p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs space-y-1"
                          >
                            <div className="flex justify-between font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                              <span className="truncate">{m.concept_id}</span>
                              <span className="tabular-nums text-[#E5A13B]">x{m.recurrence_count}</span>
                            </div>
                            <p className="text-[var(--pn-text)]">{m.question_text}</p>
                            <p className="text-[var(--pn-text-secondary)]">{m.diagnostic_feedback}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </DashboardCard>

                  <DashboardCard
                    title="Retest Progression"
                    subtitle="Score delta across retakes"
                  >
                    {retests.length === 0 ? (
                      <p className="text-xs text-[var(--pn-text-secondary)]">No retests recorded yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {retests.map((r) => (
                          <div
                            key={r.id}
                            className="p-3 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between text-xs tabular-nums"
                          >
                            <span className="font-medium truncate flex items-center gap-1.5">
                              <TrendingUp className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
                              {r.concept_name}
                            </span>
                            <span className="font-semibold text-[#16A36A]">
                              {Math.round(r.baseline_score * 100)}% → {Math.round(r.new_score * 100)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </DashboardCard>
                </div>

                {/* Quick Guidance Form */}
                <DashboardCard title={`Send Guidance to ${inspected.student.name}`}>
                  <form onSubmit={handleSendSuggestion} className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={suggestConceptId}
                        onChange={(e) => setSuggestConceptId(e.target.value)}
                        className="sm:col-span-2 px-3 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                      >
                        {(graph?.nodes || []).map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={suggestPriority}
                        onChange={(e) => setSuggestPriority(e.target.value as 'normal' | 'high')}
                        className="px-3 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                      >
                        <option value="high">High Priority</option>
                        <option value="normal">Normal Priority</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        required
                        value={suggestMessage}
                        onChange={(e) => setSuggestMessage(e.target.value)}
                        placeholder="Write personalized guidance or suggest a lecture clip..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
                      />
                      <PrimaryButton type="submit" loading={sendingSuggest}>
                        Send Guidance
                      </PrimaryButton>
                    </div>
                  </form>
                </DashboardCard>
              </>
            ) : (
              <EmptyState title="Select a student" description="Choose a student from the list to inspect their progress." />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
