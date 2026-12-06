import React from 'react';
import { ChevronRight, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import type { AuthUser } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { DueReviewItem, TeacherSuggestionItem } from '../types';
import { IconButton } from './ui/Buttons';
import { NotificationPanel } from './ui/NotificationPanel';
import { ProfileMenu } from './ui/ProfileMenu';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface TopNavbarProps {
  user: AuthUser;
  breadcrumbs: BreadcrumbItem[];
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  dueReviews?: DueReviewItem[];
  suggestions?: TeacherSuggestionItem[];
  flaggedVoiceCount?: number;
  onOpenSettings: () => void;
  onOpenRevision?: () => void;
  onOpenConcept?: (conceptId: string) => void;
  onOpenVoiceReview?: () => void;
  onLogout: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  user,
  breadcrumbs,
  mobileMenuOpen,
  onToggleMobileMenu,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  dueReviews = [],
  suggestions = [],
  flaggedVoiceCount = 0,
  onOpenSettings,
  onOpenRevision,
  onOpenConcept,
  onOpenVoiceReview,
  onLogout,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const isTeacher = user.role === 'teacher';

  return (
    <header className="h-16 border-b border-[var(--pn-border)] bg-[var(--pn-surface)]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-40">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          className="lg:hidden p-2 rounded-xl text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onToggleSidebarCollapse}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-2 rounded-xl text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]"
        >
          {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0 overflow-hidden">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={idx}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[var(--pn-text-secondary)] shrink-0" />}
                  {crumb.onClick && !isLast ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="text-[var(--pn-text-secondary)] hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)] truncate font-medium"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span
                      className={`truncate ${
                        isLast
                          ? 'text-[var(--pn-navy)] dark:text-[var(--pn-text)] font-semibold'
                          : 'text-[var(--pn-text-secondary)]'
                      }`}
                      aria-current={isLast ? 'page' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {!isTeacher && user.xp !== undefined && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--pn-cream)] dark:bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs tabular-nums">
            <span className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
              Lv {user.level ?? 1}
            </span>
            <span className="text-[var(--pn-text-secondary)]">·</span>
            <span className="font-semibold text-[#3B82F6] dark:text-[#7CAEFF]">{user.xp ?? 0} XP</span>
          </div>
        )}

        <IconButton
          label={isDark ? 'Switch to light academic theme' : 'Switch to dark mode'}
          onClick={toggleTheme}
        >
          {isDark ? <Sun className="w-4 h-4 text-[#F0B44C]" /> : <Moon className="w-4 h-4" />}
        </IconButton>

        <NotificationPanel
          dueReviews={dueReviews}
          suggestions={suggestions}
          flaggedVoiceCount={flaggedVoiceCount}
          isTeacher={isTeacher}
          onOpenRevision={onOpenRevision}
          onOpenConcept={onOpenConcept}
          onOpenVoiceReview={onOpenVoiceReview}
        />

        <ProfileMenu user={user} onOpenSettings={onOpenSettings} onLogout={onLogout} />
      </div>
    </header>
  );
};
