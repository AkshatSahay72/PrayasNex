import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import type { AuthUser } from '../../context/AuthContext';

interface ProfileMenuProps {
  user: AuthUser;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  user,
  onOpenSettings,
  onLogout,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const initials = (user.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] hover:bg-[var(--pn-surface-subtle)] shadow-[var(--pn-shadow-sm)]"
      >
        <div className="w-7 h-7 rounded-lg bg-[#243B53] dark:bg-[#3B82F6] text-white text-xs font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <div className="hidden sm:block text-left leading-tight">
          <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] max-w-[120px] truncate">
            {user.name}
          </div>
          <div className="text-[10px] text-[var(--pn-text-secondary)] capitalize">{user.role}</div>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--pn-text-secondary)] hidden sm:block" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] shadow-[var(--pn-shadow-lg)] z-50 p-1.5 animate-fade-up">
          <div className="px-3 py-2.5 border-b border-[var(--pn-border)] mb-1">
            <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
              {user.name}
            </div>
            <div className="text-[11px] text-[var(--pn-text-secondary)] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenSettings();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]"
          >
            <Settings className="w-3.5 h-3.5 text-[var(--pn-text-secondary)]" />
            <span>Profile &amp; Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#E45D5D] hover:bg-[#FFF0E6] dark:hover:bg-[#38261E]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
};
