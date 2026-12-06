import React, { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, ClipboardList, PlayCircle } from 'lucide-react';
import { apiClient } from '../api/client';
import type { StudentAssignmentCard, StudentAssignmentsBuckets } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface TodoPageProps {
  onStartTest: (conceptId: string) => void;
}

export const TodoPage: React.FC<TodoPageProps> = ({ onStartTest }) => {
  const [buckets, setBuckets] = useState<StudentAssignmentsBuckets>({ todo: [], overdue: [], done: [] });
  const [tab, setTab] = useState<'todo' | 'overdue' | 'done'>('todo');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getMyAssignments();
      setBuckets(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <LoadingSkeleton cards={3} rows={3} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load To-Do"
        description={error}
        action={<PrimaryButton onClick={load}>Retry</PrimaryButton>}
      />
    );
  }

  const list: StudentAssignmentCard[] = buckets[tab] || [];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Assigned Practice
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          To-Do
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Complete assigned concept practice sets before their due dates.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {([
          { id: 'todo', label: `To-Do (${buckets.todo.length})` },
          { id: 'overdue', label: `Overdue (${buckets.overdue.length})` },
          { id: 'done', label: `Done (${buckets.done.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
              tab === t.id
                ? 'bg-[#3B82F6] text-white border-[#3B82F6]'
                : 'bg-[var(--pn-surface)] text-[var(--pn-text-secondary)] border-[var(--pn-border)] hover:bg-[var(--pn-surface-subtle)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DashboardCard title={tab === 'todo' ? 'Upcoming Assignments' : tab === 'overdue' ? 'Overdue Assignments' : 'Completed Assignments'}>
        {list.length === 0 ? (
          <EmptyState
            bookAccent={false}
            icon={<ClipboardList className="w-6 h-6" />}
            title="No assignments yet."
            description={
              tab === 'todo'
                ? 'Assignments from your teachers will appear here.'
                : tab === 'overdue'
                ? 'You have no overdue assignments.'
                : 'Completed assignments will appear here with your scores.'
            }
          />
        ) : (
          <div className="space-y-3">
            {list.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {item.title}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        item.status === 'completed'
                          ? 'bg-[#E9F8F0] text-[#16A36A]'
                          : item.status === 'late'
                          ? 'bg-amber-50 text-amber-700'
                          : tab === 'overdue'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-[#EAF3FF] text-[#3B82F6]'
                      }`}
                    >
                      {tab === 'overdue' && item.status === 'pending' ? 'overdue' : item.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--pn-text-secondary)]">
                    Concept: <span className="font-semibold text-[var(--pn-text)]">{item.concept_name}</span>
                    {item.subject_name ? ` · ${item.subject_name}` : ''}
                  </p>
                  {item.instructions && (
                    <p className="text-xs text-[var(--pn-text-secondary)]">{item.instructions}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--pn-text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      Due {new Date(item.due_at).toLocaleString()}
                    </span>
                    {item.score !== null && item.score !== undefined && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#16A36A]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Score: {item.score}%
                      </span>
                    )}
                  </div>
                </div>

                {item.status === 'pending' && (
                  <PrimaryButton
                    size="sm"
                    onClick={() => onStartTest(item.concept_id)}
                    leftIcon={<PlayCircle className="w-4 h-4" />}
                  >
                    Start Practice
                  </PrimaryButton>
                )}
              </div>
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
};
