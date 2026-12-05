import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  CheckSquare,
  Home,
  Sliders,
  TrendingUp,
  Menu,
  X,
  ChevronRight,
  Video,
  GitBranch,
  FileText,
  LogOut,
  User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type NavTab =
  | 'home'
  | 'lecture'
  | 'notes'
  | 'learn'
  | 'practice'
  | 'progress'
  | 'teacher'
  | 'inspector';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface AppShellProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  breadcrumbs?: BreadcrumbItem[];
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentTab,
  onSelectTab,
  breadcrumbs = [],
  children
}) => {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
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

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const learnNavItems = [
    { id: 'home' as NavTab, label: 'Personal Guide', icon: Home },
    { id: 'lecture' as NavTab, label: 'Lecture Clips', icon: Video },
    { id: 'notes' as NavTab, label: 'Study Notes', icon: FileText },
    { id: 'learn' as NavTab, label: 'Curriculum', icon: BookOpen },
    { id: 'practice' as NavTab, label: 'Practice', icon: CheckSquare },
    { id: 'progress' as NavTab, label: 'Progress & Mistakes', icon: TrendingUp },
  ];

  const mentorNavItems = [
    { id: 'teacher' as NavTab, label: 'Teacher Portal', icon: GitBranch },
    { id: 'inspector' as NavTab, label: 'Quality Check', icon: Sliders },
  ];

  const renderNavButton = (item: { id: NavTab; label: string; icon: any }) => {
    const Icon = item.icon;
    const isActive = currentTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => handleNavClick(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-left border ${
          isActive
            ? 'bg-[#1A1A1E] text-[#FAFAFA] border-[#3F3F46]'
            : 'border-transparent text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#141416]'
        }`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#2563EB]' : 'text-[#71717A]'}`} />
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#0D0D0E] text-[#FAFAFA] flex flex-col antialiased">
      {/* Top Application Header */}
      <header className="h-14 border-b border-[#27272A] bg-[#0D0D0E] px-4 sm:px-6 flex items-center justify-between text-xs sticky top-0 z-40">
        <div className="flex items-center gap-3 overflow-hidden">
          <button
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-1.5 rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#141416]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-6 h-6 rounded bg-[#2563EB] flex items-center justify-center text-white font-bold text-xs">
              P
            </div>
            <span className="font-semibold text-sm tracking-tight text-[#FAFAFA]">PrayasNex</span>
          </button>

          {breadcrumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs ml-2 pl-3 border-l border-[#27272A]">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={idx}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />}
                    {crumb.onClick && !isLast ? (
                      <button
                        onClick={crumb.onClick}
                        className="text-[#A1A1AA] hover:text-[#FAFAFA] whitespace-nowrap"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span
                        className={`whitespace-nowrap ${isLast ? 'text-[#FAFAFA] font-medium' : 'text-[#A1A1AA]'}`}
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

        {/* User Account Controls */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs">
            <User className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span className="font-medium text-[#FAFAFA] hidden sm:inline">{user?.name || 'Student'}</span>
            <span className="text-[11px] text-[#71717A] capitalize hidden md:inline">
              · {user?.role || 'student'}
            </span>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="p-1.5 rounded-md bg-[#141416] border border-[#27272A] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-[#3F3F46]"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 w-64 bg-[#0D0D0E] border-r border-[#27272A] z-50 p-4 flex flex-col justify-between md:hidden transition-transform duration-150 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile Navigation"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
            <span className="font-semibold text-sm text-[#FAFAFA]">PrayasNex</span>
            <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-[#A1A1AA]">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Learning
            </div>
            {learnNavItems.map(renderNavButton)}
          </div>
          <div className="space-y-1 pt-4 border-t border-[#27272A]">
            <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Instruction
            </div>
            {mentorNavItems.map(renderNavButton)}
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="w-56 border-r border-[#27272A] bg-[#0D0D0E] hidden md:flex flex-col justify-between p-4 shrink-0">
          <div className="space-y-6 sticky top-20">
            <div className="space-y-1">
              <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Learning
              </div>
              {learnNavItems.map(renderNavButton)}
            </div>

            <div className="space-y-1 pt-4 border-t border-[#27272A]">
              <div className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                Instruction
              </div>
              {mentorNavItems.map(renderNavButton)}
            </div>
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="flex-1 overflow-y-auto bg-[#0D0D0E]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
