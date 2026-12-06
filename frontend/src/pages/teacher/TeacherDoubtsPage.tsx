import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, Send } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { DoubtThreadDetail, DoubtThreadSummary } from '../../types';
import { DashboardCard } from '../../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

export const TeacherDoubtsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [threads, setThreads] = useState<DoubtThreadSummary[]>([]);
  const [activeThread, setActiveThread] = useState<DoubtThreadDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [conceptFilter, setConceptFilter] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInbox = async (keepId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getTeacherDoubts(statusFilter || undefined, conceptFilter || undefined);
      setThreads(data);
      const targetId = keepId && data.some((t) => t.id === keepId) ? keepId : data[0]?.id;
      if (targetId) {
        const det = await apiClient.getTeacherDoubtDetail(targetId);
        setActiveThread(det);
      } else {
        setActiveThread(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load doubts inbox.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox();
  }, [statusFilter, conceptFilter]);

  const handleSelect = async (id: string) => {
    try {
      const det = await apiClient.getTeacherDoubtDetail(id);
      setActiveThread(det);
    } catch (err: any) {
      showToast('Failed to load thread', { description: err?.message, variant: 'error' });
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyBody.trim()) return;
    try {
      setSending(true);
      const updated = await apiClient.replyTeacherDoubt(activeThread.id, replyBody.trim());
      setActiveThread(updated);
      setReplyBody('');
      setThreads((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, status: updated.status, message_count: updated.message_count } : t))
      );
      showToast('Reply sent to student', { variant: 'success' });
    } catch (err: any) {
      showToast('Could not send reply', { description: err?.message, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleResolve = async () => {
    if (!activeThread) return;
    try {
      const updated = await apiClient.resolveTeacherDoubt(activeThread.id);
      setActiveThread(updated);
      setThreads((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, status: updated.status } : t))
      );
      showToast('Doubt marked resolved', { variant: 'success' });
    } catch (err: any) {
      showToast('Could not resolve doubt', { description: err?.message, variant: 'error' });
    }
  };

  const conceptOptions = Array.from(
    new Map(threads.map((t) => [t.concept_id, t.concept_name])).entries()
  );

  if (loading) {
    return <LoadingSkeleton cards={2} rows={4} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load Doubts Inbox"
        description={error}
        action={<PrimaryButton onClick={() => loadInbox()}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Student Support
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Doubts Inbox
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)]">
            Answer student questions on concepts and mark resolved threads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter doubts by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-2 text-xs text-[var(--pn-text)]"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="answered">Answered</option>
            <option value="resolved">Resolved</option>
          </select>
          <select
            aria-label="Filter doubts by concept"
            value={conceptFilter}
            onChange={(e) => setConceptFilter(e.target.value)}
            className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3 py-2 text-xs text-[var(--pn-text)]"
          >
            <option value="">All concepts</option>
            {conceptOptions.map(([cid, cname]) => (
              <option key={cid} value={cid}>
                {cname}
              </option>
            ))}
          </select>
        </div>
      </header>

      {threads.length === 0 ? (
        <EmptyState
          bookAccent={false}
          icon={<HelpCircle className="w-6 h-6" />}
          title="No doubts in your inbox"
          description="Student doubts matching your filters will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <DashboardCard title="Threads" subtitle={`${threads.length} thread(s)`} className="lg:col-span-5">
            <div className="space-y-2.5">
              {threads.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => handleSelect(th.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition ${
                    activeThread?.id === th.id
                      ? 'border-[#3B82F6] bg-[#EAF3FF]/50 dark:bg-[#1E2E47]/50'
                      : 'border-[var(--pn-border)] bg-[var(--pn-surface-subtle)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {th.title}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        th.status === 'resolved'
                          ? 'bg-[#E9F8F0] text-[#16A36A]'
                          : th.status === 'answered'
                          ? 'bg-[#EAF3FF] text-[#3B82F6]'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {th.status}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--pn-text-secondary)] mt-1">
                    {th.student_name} · {th.concept_name}
                  </div>
                </button>
              ))}
            </div>
          </DashboardCard>

          <DashboardCard
            title={activeThread ? activeThread.title : 'Thread'}
            subtitle={activeThread ? `${activeThread.student_name} · ${activeThread.concept_name}` : ''}
            className="lg:col-span-7"
          >
            {!activeThread ? (
              <EmptyState bookAccent={false} title="Select a thread" description="Choose a thread on the left." />
            ) : (
              <div className="space-y-4">
                <div className="flex justify-end">
                  {activeThread.status !== 'resolved' && (
                    <SecondaryButton
                      size="sm"
                      onClick={handleResolve}
                      leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A]" />}
                    >
                      Mark resolved
                    </SecondaryButton>
                  )}
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {activeThread.messages.map((m) => {
                    const isMine = m.sender_id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3.5 text-sm ${
                          isMine
                            ? 'bg-[#EAF3FF] dark:bg-[#1E2E47] ml-6'
                            : 'bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] mr-6'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-[var(--pn-text-secondary)] mb-1">
                          <span className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                            {m.sender_name} ({m.sender_role})
                          </span>
                          <span>{new Date(m.created_at).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-[var(--pn-text)] whitespace-pre-wrap">{m.body}</p>
                      </div>
                    );
                  })}
                </div>

                {activeThread.status !== 'resolved' && (
                  <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-[var(--pn-border)]">
                    <input
                      type="text"
                      maxLength={2000}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Reply to student..."
                      className="flex-1 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-bg)] px-3.5 py-2 text-sm text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
                    />
                    <PrimaryButton size="sm" type="submit" loading={sending} leftIcon={<Send className="w-3.5 h-3.5" />}>
                      Reply
                    </PrimaryButton>
                  </form>
                )}
              </div>
            )}
          </DashboardCard>
        </div>
      )}
    </div>
  );
};
