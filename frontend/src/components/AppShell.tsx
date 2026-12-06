import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import type { DueReviewItem, TeacherSuggestionItem } from '../types';
import { Sidebar, type NavTab } from './Sidebar';
import { TopNavbar, type BreadcrumbItem } from './TopNavbar';
import { BrandLogo } from './BrandLogo';

export type { NavTab, BreadcrumbItem };

interface AppShellProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenConcept?: (conceptId: string) => void;
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentTab,
  onSelectTab,
  onOpenConcept,
  breadcrumbs = [],
  children,
}) => {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [dueReviews, setDueReviews] = useState<DueReviewItem[]>([]);
  const [suggestions, setSuggestions] = useState<TeacherSuggestionItem[]>([]);
  const [flaggedVoiceCount, setFlaggedVoiceCount] = useState(0);

  const role: 'student' | 'teacher' = user?.role === 'teacher' ? 'teacher' : 'student';

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadAlerts = async () => {
      if (role === 'teacher') {
        const ov = await apiClient.getTeacherOverview().catch(() => null);
        if (active && ov) {
          setFlaggedVoiceCount(ov.metrics?.flagged_asr_count || 0);
        }
      } else {
        const [due, sugs] = await Promise.all([
          apiClient.getDueReviews(user.id).catch(() => []),
          apiClient.getStudentSuggestions(user.id).catch(() => []),
        ]);
        if (active) {
          setDueReviews(due);
          setSuggestions(sugs);
        }
      }
    };
    loadAlerts();
    return () => {
      active = false;
    };
  }, [user?.id, role, currentTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMenuOpen) setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  if (!user) return null;

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const badges: Partial<Record<NavTab, number>> =
    role === 'teacher'
      ? flaggedVoiceCount > 0
        ? { teacher_voice_review: flaggedVoiceCount }
        : {}
      : dueReviews.length > 0
      ? { smart_revision: dueReviews.length }
      : {};

  return (
    <div className="min-h-screen bg-[var(--pn-bg)] text-[var(--pn-text)] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--pn-border)] bg-[var(--pn-surface)] sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <Sidebar
          role={role}
          currentTab={currentTab}
          onSelectTab={handleNavClick}
          badges={badges}
          collapsed={sidebarCollapsed}
          onNavigateHome={() => handleNavClick(role === 'teacher' ? 'teacher_overview' : 'overview')}
        />
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[#182230]/50 backdrop-blur-[1px] z-50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-y-0 left-0 w-72 bg-[var(--pn-surface)] border-r border-[var(--pn-border)] z-50 lg:hidden transition-transform duration-200 overflow-y-auto ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--pn-border)]">
          <BrandLogo size="sm" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <Sidebar
          role={role}
          currentTab={currentTab}
          onSelectTab={handleNavClick}
          badges={badges}
          onNavigateHome={() => handleNavClick(role === 'teacher' ? 'teacher_overview' : 'overview')}
        />
      </div>

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopNavbar
          user={user}
          breadcrumbs={breadcrumbs}
          mobileMenuOpen={mobileMenuOpen}
          onToggleMobileMenu={() => setMobileMenuOpen((p) => !p)}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
          dueReviews={dueReviews}
          suggestions={suggestions}
          flaggedVoiceCount={flaggedVoiceCount}
          onOpenSettings={() =>
            handleNavClick(role === 'teacher' ? 'teacher_settings' : 'settings')
          }
          onOpenRevision={() => handleNavClick('smart_revision')}
          onOpenConcept={(cid) => {
            if (onOpenConcept) onOpenConcept(cid);
            else handleNavClick('learning');
          }}
          onOpenVoiceReview={() => handleNavClick('teacher_voice_review')}
          onLogout={logout}
        />

        <main className="flex-1">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 animate-fade-up">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
