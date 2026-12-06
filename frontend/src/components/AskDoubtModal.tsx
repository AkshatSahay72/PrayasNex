import React, { useState } from 'react';
import { HelpCircle, Send, X } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PrimaryButton, SecondaryButton } from './ui/Buttons';

interface AskDoubtModalProps {
  open: boolean;
  conceptId: string;
  conceptName: string;
  onClose: () => void;
  onCreated?: () => void;
}

export const AskDoubtModal: React.FC<AskDoubtModalProps> = ({
  open,
  conceptId,
  conceptName,
  onClose,
  onCreated,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const hasTeacher = Boolean(user?.assigned_teacher_id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    try {
      setSubmitting(true);
      setError(null);
      await apiClient.createDoubt({
        concept_id: conceptId,
        title: title.trim(),
        body: body.trim(),
      });
      setTitle('');
      setBody('');
      showToast('Doubt sent to your teacher!', { variant: 'success' });
      onCreated?.();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to send doubt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#EAF3FF] text-[#3B82F6] flex items-center justify-center">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">Ask a Doubt</h3>
              <p className="text-xs text-[var(--pn-text-secondary)] truncate max-w-[260px]">{conceptName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--pn-text-secondary)] hover:bg-[var(--pn-surface-subtle)]"
            aria-label="Close doubt modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!hasTeacher ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
            <p className="font-semibold">Join a teacher/room to ask doubts</p>
            <p>You can join a classroom from My Rooms or request a teacher from Find a Teacher.</p>
            <div className="pt-1 flex justify-end">
              <SecondaryButton size="sm" onClick={onClose}>
                Close
              </SecondaryButton>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--pn-text)] mb-1">
                Question Title
              </label>
              <input
                type="text"
                required
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of your question..."
                className="w-full rounded-xl border border-[var(--pn-border)] bg-[var(--pn-bg)] px-3 py-2 text-sm text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--pn-text)] mb-1">
                Details
              </label>
              <textarea
                required
                rows={4}
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Explain what is confusing you..."
                className="w-full rounded-xl border border-[var(--pn-border)] bg-[var(--pn-bg)] px-3 py-2 text-sm text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <SecondaryButton size="sm" onClick={onClose}>
                Cancel
              </SecondaryButton>
              <PrimaryButton size="sm" type="submit" loading={submitting} leftIcon={<Send className="w-3.5 h-3.5" />}>
                Send Doubt
              </PrimaryButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
