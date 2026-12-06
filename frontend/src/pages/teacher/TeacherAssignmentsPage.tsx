import React, { useEffect, useState } from 'react';
import { ClipboardList, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type {
  SubjectDetail,
  TeacherAssignmentDetail,
  TeacherAssignmentSummary,
  TeacherStudentRow,
} from '../../types';
import { DashboardCard } from '../../components/ui/Cards';
import { PrimaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

export const TeacherAssignmentsPage: React.FC = () => {
  const { showToast } = useToast();
  const [assignments, setAssignments] = useState<TeacherAssignmentSummary[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<TeacherAssignmentDetail | null>(null);
  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [students, setStudents] = useState<TeacherStudentRow[]>([]);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [conceptId, setConceptId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [targetAll, setTargetAll] = useState(true);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async (keepId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const [asgns, subjs, stus] = await Promise.all([
        apiClient.getTeacherAssignments(),
        apiClient.getSubjects().catch(() => []),
        apiClient.getTeacherStudents().catch(() => []),
      ]);
      setAssignments(asgns);
      setSubjects(subjs);
      setStudents(stus);

      if (!conceptId && subjs[0]?.topics[0]?.concepts[0]?.id) {
        setConceptId(subjs[0].topics[0].concepts[0].id);
      }

      const targetId = keepId && asgns.some((a) => a.id === keepId) ? keepId : asgns[0]?.id;
      if (targetId) {
        const det = await apiClient.getTeacherAssignmentDetail(targetId);
        setSelectedDetail(det);
      } else {
        setSelectedDetail(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const conceptOptions = subjects.flatMap((s) =>
    s.topics.flatMap((t) =>
      t.concepts.map((c) => ({
        id: c.id,
        label: `${s.name} › ${t.name} › ${c.name}`,
      }))
    )
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !conceptId || !dueAt) return;
    try {
      setCreating(true);
      const created = await apiClient.createTeacherAssignment({
        title: title.trim(),
        instructions: instructions.trim() || undefined,
        concept_id: conceptId,
        due_at: new Date(dueAt).toISOString(),
        all: targetAll,
        student_ids: targetAll ? undefined : selectedStudentIds,
      });
      setTitle('');
      setInstructions('');
      showToast(`Assigned "${created.title}" to ${created.total_students} student(s)`, { variant: 'success' });
      await loadAll(created.id);
    } catch (err: any) {
      showToast('Failed to create assignment', { description: err?.message, variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleSelectAssignment = async (id: string) => {
    try {
      const det = await apiClient.getTeacherAssignmentDetail(id);
      setSelectedDetail(det);
    } catch (err: any) {
      showToast('Failed to load assignment details', { description: err?.message, variant: 'error' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiClient.deleteTeacherAssignment(id);
      showToast('Assignment deleted', { variant: 'success' });
      await loadAll();
    } catch (err: any) {
      showToast('Failed to delete assignment', { description: err?.message, variant: 'error' });
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={3} rows={3} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load Assignments"
        description={error}
        action={<PrimaryButton onClick={() => loadAll()}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Coursework &amp; Practice Tasks
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Assignments
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Assign concept practice with due dates and track student completion automatically.
        </p>
      </header>

      <DashboardCard title="Create Assignment" subtitle="Auto-enrolls target students and notifies them" tone="cream">
        <form onSubmit={handleCreate} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assignment title..."
              className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3.5 py-2.5 text-sm text-[var(--pn-text)]"
            />
            <select
              required
              value={conceptId}
              onChange={(e) => setConceptId(e.target.value)}
              className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-2.5 text-sm text-[var(--pn-text)]"
            >
              <option value="">Select concept...</option>
              {conceptOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              required
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3.5 py-2.5 text-sm text-[var(--pn-text)]"
            />
          </div>

          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Instructions (optional)..."
            className="w-full rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3.5 py-2 text-sm text-[var(--pn-text)]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 font-medium">
                <input
                  type="radio"
                  checked={targetAll}
                  onChange={() => setTargetAll(true)}
                />
                All linked students ({students.length})
              </label>
              <label className="inline-flex items-center gap-1.5 font-medium">
                <input
                  type="radio"
                  checked={!targetAll}
                  onChange={() => setTargetAll(false)}
                />
                Select students
              </label>
            </div>

            <PrimaryButton type="submit" loading={creating} leftIcon={<Plus className="w-4 h-4" />}>
              Create Assignment
            </PrimaryButton>
          </div>

          {!targetAll && (
            <div className="flex flex-wrap gap-2 pt-1">
              {students.map((st) => {
                const checked = selectedStudentIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedStudentIds((prev) => [...prev, st.id]);
                        else setSelectedStudentIds((prev) => prev.filter((id) => id !== st.id));
                      }}
                    />
                    {st.name}
                  </label>
                );
              })}
            </div>
          )}
        </form>
      </DashboardCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <DashboardCard title="Assignments" subtitle={`${assignments.length} total`} className="lg:col-span-5">
          {assignments.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<ClipboardList className="w-6 h-6" />}
              title="No assignments created yet"
              description="Use the form above to assign concept practice to your students."
            />
          ) : (
            <div className="space-y-2.5">
              {assignments.map((a) => (
                <div
                  key={a.id}
                  onClick={() => handleSelectAssignment(a.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    selectedDetail?.id === a.id
                      ? 'border-[#3B82F6] bg-[#EAF3FF]/50 dark:bg-[#1E2E47]/50'
                      : 'border-[var(--pn-border)] bg-[var(--pn-surface-subtle)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {a.title}
                      </div>
                      <div className="text-xs text-[var(--pn-text-secondary)]">
                        {a.concept_name} · Due {new Date(a.due_at).toLocaleDateString()}
                      </div>
                      <div className="text-[11px] text-[var(--pn-text-secondary)] mt-1">
                        {a.completed_count} completed · {a.pending_count} pending · {a.late_count} late
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(a.id);
                      }}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                      title="Delete assignment"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        <DashboardCard
          title={selectedDetail ? `Completion: ${selectedDetail.title}` : 'Completion Table'}
          subtitle={selectedDetail ? selectedDetail.concept_name : 'Select an assignment to inspect submissions'}
          className="lg:col-span-7"
        >
          {!selectedDetail ? (
            <EmptyState bookAccent={false} title="No assignment selected" description="Select an assignment on the left." />
          ) : selectedDetail.submissions.length === 0 ? (
            <EmptyState bookAccent={false} title="No students assigned" description="No submissions tracked for this assignment." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--pn-border)] text-[var(--pn-text-secondary)]">
                    <th className="py-2 pr-3 font-semibold">Student</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Score</th>
                    <th className="py-2 font-semibold">Completed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pn-border)]">
                  {selectedDetail.submissions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--pn-text)]">{sub.student_name}</td>
                      <td className="py-2.5 pr-3 capitalize">{sub.status}</td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {sub.score !== null && sub.score !== undefined ? `${sub.score}%` : '—'}
                      </td>
                      <td className="py-2.5 text-[var(--pn-text-secondary)]">
                        {sub.completed_at ? new Date(sub.completed_at).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashboardCard>
      </div>
    </div>
  );
};
