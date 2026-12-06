import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, Send, UserPlus, Users, XCircle } from 'lucide-react';
import { apiClient } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { JoinRequestItem, TeacherDirectoryItem } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { SearchBar } from '../components/ui/SearchBar';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

export const FindTeacherPage: React.FC = () => {
  const { showToast } = useToast();
  const [teachers, setTeachers] = useState<TeacherDirectoryItem[]>([]);
  const [requests, setRequests] = useState<JoinRequestItem[]>([]);
  const [search, setSearch] = useState('');
  const [messageMap, setMessageMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (q?: string) => {
    try {
      setLoading(true);
      setError(null);
      const [dir, reqs] = await Promise.all([
        apiClient.getTeacherDirectory(q),
        apiClient.getMyJoinRequests(),
      ]);
      setTeachers(dir);
      setRequests(reqs);
    } catch (err: any) {
      setError(err?.message || 'Failed to load teacher directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestJoin = async (teacherId: string) => {
    try {
      setSendingId(teacherId);
      const created = await apiClient.requestJoinTeacher(teacherId, {
        message: messageMap[teacherId]?.trim() || undefined,
      });
      setRequests((prev) => [created, ...prev]);
      setMessageMap((prev) => ({ ...prev, [teacherId]: '' }));
      showToast('Join request sent!', { variant: 'success' });
    } catch (err: any) {
      showToast('Could not send request', { description: err?.message, variant: 'error' });
    } finally {
      setSendingId(null);
    }
  };

  const handleCancel = async (reqId: string) => {
    try {
      setCancellingId(reqId);
      await apiClient.cancelJoinRequest(reqId);
      setRequests((prev) =>
        prev.map((r) => (r.id === reqId ? { ...r, status: 'cancelled' } : r))
      );
      showToast('Request cancelled', { variant: 'success' });
    } catch (err: any) {
      showToast('Could not cancel request', { description: err?.message, variant: 'error' });
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={3} rows={3} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load Find a Teacher"
        description={error}
        action={<PrimaryButton onClick={() => loadData(search)}>Retry</PrimaryButton>}
      />
    );
  }

  const pendingTeacherIds = new Set(
    requests.filter((r) => r.status === 'pending').map((r) => r.teacher_id)
  );

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Instructor Directory
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Find a Teacher
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Browse instructors and send a join request to connect with their classroom.
        </p>
      </header>

      <div className="flex flex-col sm:flex-row gap-3">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search teachers by name..."
          className="flex-1"
        />
        <PrimaryButton onClick={() => loadData(search)}>Search</PrimaryButton>
      </div>

      <DashboardCard title="Available Teachers" subtitle="Send a request to join an instructor's classroom">
        {teachers.length === 0 ? (
          <EmptyState
            bookAccent={false}
            icon={<Users className="w-6 h-6" />}
            title="No teachers found"
            description="Try a different search term or check back later."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teachers.map((t) => {
              const isPending = pendingTeacherIds.has(t.id);
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">{t.name}</h3>
                      <p className="text-xs text-[var(--pn-text-secondary)]">
                        {t.student_count} linked {t.student_count === 1 ? 'student' : 'students'}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--pn-surface)] border border-[var(--pn-border)] px-2.5 py-0.5 text-xs text-[var(--pn-text-secondary)]">
                      <BookOpen className="w-3 h-3" /> {t.subjects.length} subjects
                    </span>
                  </div>

                  {t.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {t.subjects.slice(0, 4).map((s) => (
                        <span
                          key={s.id}
                          className="rounded-lg bg-[var(--pn-surface)] border border-[var(--pn-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--pn-text)]"
                        >
                          {s.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={messageMap[t.id] || ''}
                      onChange={(e) => setMessageMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="Optional note..."
                      disabled={isPending}
                      className="flex-1 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-2 text-xs text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
                    />
                    <PrimaryButton
                      size="sm"
                      disabled={isPending}
                      loading={sendingId === t.id}
                      onClick={() => handleRequestJoin(t.id)}
                      leftIcon={isPending ? <Clock className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    >
                      {isPending ? 'Requested' : 'Request to Join'}
                    </PrimaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DashboardCard>

      <DashboardCard title="My Join Requests" subtitle="Track status of your sent requests">
        {requests.length === 0 ? (
          <EmptyState
            bookAccent={false}
            icon={<Send className="w-5 h-5" />}
            title="No join requests yet"
            description="Requests you send to teachers will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] px-4 py-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                    {r.teacher_name || r.teacher_id}
                    {r.room_name ? ` · ${r.room_name}` : ''}
                  </div>
                  {r.message && <p className="text-xs text-[var(--pn-text-secondary)]">{r.message}</p>}
                </div>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                      r.status === 'approved'
                        ? 'bg-[#E9F8F0] text-[#16A36A]'
                        : r.status === 'rejected'
                        ? 'bg-red-50 text-red-600'
                        : r.status === 'cancelled'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {r.status}
                  </span>
                  {r.status === 'pending' && (
                    <SecondaryButton
                      size="sm"
                      loading={cancellingId === r.id}
                      onClick={() => handleCancel(r.id)}
                      leftIcon={<XCircle className="w-3.5 h-3.5" />}
                    >
                      Cancel
                    </SecondaryButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
};
