import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from '../api/client';

interface GenerateSubjectModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (subjectId: string) => void;
}

export const GenerateSubjectModal: React.FC<GenerateSubjectModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [goal, setGoal] = useState('');
  const [maxTopics, setMaxTopics] = useState(3);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ id: string; name: string; description?: string } | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  if (!open) return null;

  const resetAndClose = () => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    setSubmitting(false);
    setProgress(0);
    setStatusText('');
    setError(null);
    setDuplicate(null);
    onClose();
  };

  const handleGenerate = async (force = false) => {
    if (!title.trim()) {
      setError('Please enter a subject title.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setDuplicate(null);
    setProgress(5);
    setStatusText('Queueing AI curriculum generation...');

    try {
      const init = await apiClient.generateSubjectAsync({
        title: title.trim(),
        level,
        goal: goal.trim() || undefined,
        max_topics: maxTopics,
        force,
      });

      if (init.status === 'duplicate_found' && init.existing_subject) {
        setSubmitting(false);
        setDuplicate(init.existing_subject);
        return;
      }

      const jobId = init.job_id;
      if (!jobId) {
        throw new Error(init.message || 'No job ID returned.');
      }

      setStatusText('Generating topics, prerequisite graph, study guides, and practice MCQs...');
      pollRef.current = window.setInterval(async () => {
        try {
          const job = await apiClient.getGenerationJob(jobId);
          setProgress(job.progress || 0);
          if (job.status === 'succeeded' && job.subject_id) {
            if (pollRef.current) window.clearInterval(pollRef.current);
            setProgress(100);
            setStatusText('Subject ready!');
            setSubmitting(false);
            onSuccess(job.subject_id);
          } else if (job.status === 'failed') {
            if (pollRef.current) window.clearInterval(pollRef.current);
            setSubmitting(false);
            setError(job.error || 'Subject generation failed.');
          }
        } catch (err) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          setSubmitting(false);
          setError(err instanceof Error ? err.message : 'Failed to poll generation status.');
        }
      }, 1500);
    } catch (err) {
      setSubmitting(false);
      setError(err instanceof Error ? err.message : 'Failed to start generation.');
    }
  };

  const handleEnrollExisting = async () => {
    if (!duplicate) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiClient.enrollInSubject(duplicate.id);
      setSubmitting(false);
      onSuccess(duplicate.id);
    } catch (err) {
      setSubmitting(false);
      setError(err instanceof Error ? err.message : 'Failed to enroll in existing subject.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#E7ECF2] bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF3FF] text-[#3B82F6]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#182230]">Generate Subject with AI</h2>
              <p className="text-xs text-[#64748B]">Build a full curriculum, knowledge map &amp; practice bank</p>
            </div>
          </div>
          <button
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#182230] mb-1">What do you want to learn?</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Data Structures, Linear Algebra, Macroeconomics"
              disabled={submitting}
              className="w-full rounded-xl border border-[#E7ECF2] px-3.5 py-2.5 text-sm text-[#182230] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#182230] mb-1">Level</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
                disabled={submitting}
                className="w-full rounded-xl border border-[#E7ECF2] px-3 py-2.5 text-sm text-[#182230] focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#182230] mb-1">Topics (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={maxTopics}
                onChange={(e) => setMaxTopics(Math.max(1, Math.min(5, Number(e.target.value) || 3)))}
                disabled={submitting}
                className="w-full rounded-xl border border-[#E7ECF2] px-3.5 py-2.5 text-sm text-[#182230] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#182230] mb-1">Learning Goal (optional)</label>
            <textarea
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g., Prepare for coding interviews or master core intuitions"
              disabled={submitting}
              className="w-full rounded-xl border border-[#E7ECF2] px-3.5 py-2 text-sm text-[#182230] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          {submitting && (
            <div className="rounded-xl border border-[#EAF3FF] bg-[#F7FAFF] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#243B53]">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B82F6]" />
                  {statusText}
                </span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#3B82F6] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {duplicate && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-semibold">Similar subject found: {duplicate.name}</p>
                  {duplicate.description && <p className="text-amber-800 mt-0.5">{duplicate.description}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleEnrollExisting}
                  className="rounded-lg bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-600"
                >
                  Enroll in Existing
                </button>
                <button
                  onClick={() => handleGenerate(true)}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Generate New Anyway
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            onClick={resetAndClose}
            disabled={submitting}
            className="rounded-xl border border-[#E7ECF2] px-4 py-2 text-sm font-medium text-[#64748B] hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={() => handleGenerate(false)}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-2 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {submitting ? 'Generating...' : 'Generate Subject'}
          </button>
        </div>
      </div>
    </div>
  );
};
