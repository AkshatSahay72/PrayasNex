import React, { useEffect, useRef, useState } from 'react';
import { Bell, CalendarClock, MessageSquare, Sparkles } from 'lucide-react';
import type { DueReviewItem, TeacherSuggestionItem } from '../../types';

interface NotificationPanelProps {
  dueReviews: DueReviewItem[];
  suggestions: TeacherSuggestionItem[];
  flaggedVoiceCount?: number;
  isTeacher?: boolean;
  onOpenRevision?: () => void;
  onOpenConcept?: (conceptId: string) => void;
  onOpenVoiceReview?: () => void;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  dueReviews,
  suggestions,
  flaggedVoiceCount = 0,
  isTeacher = false,
  onOpenRevision,
  onOpenConcept,
  onOpenVoiceReview,
}) => {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const pendingSuggestions = suggestions.filter((s) => !s.is_completed);
  const totalCount = isTeacher
    ? flaggedVoiceCount
    : dueReviews.length + pendingSuggestions.length;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open notifications"
        aria-expanded={open}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)] shadow-[var(--pn-shadow-sm)]"
      >
        <Bell className="w-4 h-4" />
        {totalCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {totalCount > 9 ? '9+' : totalCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] z-50 overflow-hidden animate-fade-up">
          <div className="px-4 py-3 border-b border-[var(--pn-border)] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
              Notifications
            </span>
            <span className="text-[11px] text-[var(--pn-text-secondary)] tabular-nums">
              {totalCount} active
            </span>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--pn-border)]">
            {totalCount === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--pn-text-secondary)]">
                All caught up! No pending reminders right now.
              </div>
            ) : isTeacher ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenVoiceReview?.();
                }}
                className="w-full text-left p-4 hover:bg-[var(--pn-surface-subtle)] flex items-start gap-3"
              >
                <div className="w-8 h-8 rounded-xl bg-[var(--pn-peach)] text-[#C27803] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                    {flaggedVoiceCount} voice submission{flaggedVoiceCount === 1 ? '' : 's'} need review
                  </div>
                  <p className="text-[var(--pn-text-secondary)]">
                    Low-confidence ASR responses waiting for instructor verification.
                  </p>
                </div>
              </button>
            ) : (
              <>
                {pendingSuggestions.map((sg) => (
                  <button
                    key={sg.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenConcept?.(sg.concept_id);
                    }}
                    className="w-full text-left p-3.5 hover:bg-[var(--pn-surface-subtle)] flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[var(--pn-lavender)] text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 text-xs space-y-0.5">
                      <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                        Mentor guidance · {sg.concept_name}
                      </div>
                      <p className="text-[var(--pn-text-secondary)] line-clamp-2">{sg.message}</p>
                    </div>
                  </button>
                ))}
                {dueReviews.map((rev) => (
                  <button
                    key={rev.concept_id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenRevision?.();
                    }}
                    className="w-full text-left p-3.5 hover:bg-[var(--pn-surface-subtle)] flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[var(--pn-sky)] text-[#3B82F6] flex items-center justify-center shrink-0">
                      <CalendarClock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 text-xs space-y-0.5">
                      <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                        Due for revision · {rev.concept_name}
                      </div>
                      <p className="text-[var(--pn-text-secondary)] tabular-nums">
                        Mastery: {Math.round(rev.mastery * 100)}% · Interval: {rev.review_interval_days}d
                      </p>
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
