import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AppNotificationItem, DueReviewItem, TeacherSuggestionItem } from '../../types';

interface NotificationPanelProps {
  dueReviews?: DueReviewItem[];
  suggestions?: TeacherSuggestionItem[];
  flaggedVoiceCount?: number;
  isTeacher?: boolean;
  onOpenRevision?: () => void;
  onOpenConcept?: (conceptId: string) => void;
  onOpenVoiceReview?: () => void;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = () => {
  const { user, token } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!user || !token) return;
    try {
      const data = await apiClient.getNotifications(15, 0);
      setItems(data.items);
      setUnreadCount(data.unread_count);
    } catch {
      // ignore transient poll errors
    }
  }, [user, token]);

  useEffect(() => {
    if (!user || !token) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    fetchNotifications();
    const timer = window.setInterval(fetchNotifications, 60_000);
    const onFocus = () => fetchNotifications();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [user, token, fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    fetchNotifications();
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open, fetchNotifications]);

  const handleClickNotification = async (n: AppNotificationItem) => {
    if (!n.read_at) {
      try {
        await apiClient.markNotificationRead(n.id);
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    if (n.link) {
      window.location.hash = n.link.startsWith('#') ? n.link : `#/${n.link.replace(/^\/+/, '')}`;
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at || nowIso })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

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
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] z-50 overflow-hidden animate-fade-up">
          <div className="px-4 py-3 border-b border-[var(--pn-border)] flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B82F6] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--pn-border)]">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--pn-text-secondary)]">
                You&apos;re all caught up
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleClickNotification(n)}
                  className={`w-full text-left p-3.5 hover:bg-[var(--pn-surface-subtle)] flex items-start gap-2.5 ${
                    !n.read_at ? 'bg-[#EAF3FF]/40 dark:bg-[#1E2E47]/40' : ''
                  }`}
                >
                  <span
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      !n.read_at ? 'bg-[#3B82F6]' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1 text-xs space-y-0.5">
                    <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                      {n.title}
                    </div>
                    {n.body && (
                      <p className="text-[var(--pn-text-secondary)] line-clamp-2">{n.body}</p>
                    )}
                    <div className="text-[10px] text-[var(--pn-text-secondary)]">
                      {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
