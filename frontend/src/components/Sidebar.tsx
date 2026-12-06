import React from 'react';
import {
  Award,
  BookOpen,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Download,
  FileText,
  GitBranch,
  HelpCircle,
  Home,
  Layers,
  Lightbulb,
  Megaphone,
  Mic,
  Network,
  RotateCcw,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
  Video,
  AlertTriangle,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export type StudentNavTab =
  | 'overview'
  | 'learning'
  | 'knowledge_map'
  | 'lectures'
  | 'practice'
  | 'voice_practice'
  | 'mistake_bank'
  | 'smart_revision'
  | 'my_notes'
  | 'achievements'
  | 'todo'
  | 'doubts'
  | 'my_rooms'
  | 'find_teacher'
  | 'settings';

export type TeacherNavTab =
  | 'teacher_overview'
  | 'teacher_students'
  | 'teacher_progress'
  | 'teacher_bottlenecks'
  | 'teacher_suggestions'
  | 'teacher_broadcast'
  | 'teacher_voice_review'
  | 'teacher_graph'
  | 'teacher_exports'
  | 'teacher_settings'
  | 'teacher_rooms'
  | 'teacher_assignments'
  | 'teacher_doubts';

export type NavTab = StudentNavTab | TeacherNavTab;

export interface NavItemConfig {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export const STUDENT_NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'learning', label: 'My Learning', icon: BookOpen },
  { id: 'knowledge_map', label: 'Knowledge Map', icon: Network },
  { id: 'lectures', label: 'Lectures', icon: Video },
  { id: 'practice', label: 'Practice', icon: CheckSquare },
  { id: 'voice_practice', label: 'Voice Practice', icon: Mic },
  { id: 'mistake_bank', label: 'Mistake Bank', icon: RotateCcw },
  { id: 'smart_revision', label: 'Smart Revision', icon: CalendarClock },
  { id: 'my_notes', label: 'My Notes', icon: FileText },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'todo', label: 'To-Do', icon: ClipboardList },
  { id: 'doubts', label: 'My Doubts', icon: HelpCircle },
  { id: 'my_rooms', label: 'My Rooms', icon: Layers },
  { id: 'find_teacher', label: 'Find a Teacher', icon: UserPlus },
  { id: 'settings', label: 'Profile & Settings', icon: Settings },
];

export const TEACHER_NAV_ITEMS: NavItemConfig[] = [
  { id: 'teacher_overview', label: 'Overview', icon: Home },
  { id: 'teacher_students', label: 'My Students', icon: Users },
  { id: 'teacher_progress', label: 'Student Progress', icon: TrendingUp },
  { id: 'teacher_bottlenecks', label: 'Class Bottlenecks', icon: AlertTriangle },
  { id: 'teacher_suggestions', label: 'Concept Suggestions', icon: Lightbulb },
  { id: 'teacher_broadcast', label: 'Guidance Broadcast', icon: Megaphone },
  { id: 'teacher_voice_review', label: 'Voice Review', icon: Mic },
  { id: 'teacher_graph', label: 'Knowledge Graph Validation', icon: GitBranch },
  { id: 'teacher_exports', label: 'Research Exports', icon: Download },
  { id: 'teacher_settings', label: 'Settings', icon: Settings },
  { id: 'teacher_rooms', label: 'Rooms', icon: Layers },
  { id: 'teacher_assignments', label: 'Assignments', icon: ClipboardList },
  { id: 'teacher_doubts', label: 'Doubts Inbox', icon: HelpCircle },
];

interface SidebarProps {
  role: 'student' | 'teacher';
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  badges?: Partial<Record<NavTab, number>>;
  collapsed?: boolean;
  onNavigateHome?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  role,
  currentTab,
  onSelectTab,
  badges = {},
  collapsed = false,
  onNavigateHome,
}) => {
  const items = role === 'teacher' ? TEACHER_NAV_ITEMS : STUDENT_NAV_ITEMS;

  return (
    <div className="flex flex-col h-full justify-between py-4 px-3">
      <div className="space-y-5">
        <div className="px-2">
          <button type="button" onClick={onNavigateHome} className="text-left focus:outline-none">
            {collapsed ? (
              <div className="w-9 h-9 rounded-xl bg-[#243B53] dark:bg-[#3B82F6] text-white flex items-center justify-center font-bold text-sm">
                P
              </div>
            ) : (
              <BrandLogo size="md" showTagline />
            )}
          </button>
        </div>

        <div className="space-y-1">
          {!collapsed && (
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)] flex items-center gap-1.5">
              <Layers className="w-3 h-3" />
              <span>{role === 'teacher' ? 'Instructor Workspace' : 'Learning Workspace'}</span>
            </div>
          )}

          <nav aria-label="Main navigation" className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              const badgeCount = badges[item.id];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-all ${
                    isActive
                      ? 'bg-[var(--pn-sky)] text-[#1D4ED8] dark:text-[#7CAEFF] font-semibold shadow-[var(--pn-shadow-sm)]'
                      : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-navy)] dark:hover:text-[var(--pn-text)] hover:bg-[var(--pn-surface-subtle)]'
                  }`}
                >
                  {isActive && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#3B82F6] dark:bg-[#7CAEFF]"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-[#3B82F6] dark:text-[#7CAEFF]'
                        : 'text-[var(--pn-text-secondary)] group-hover:text-[var(--pn-navy)] dark:group-hover:text-[var(--pn-text)]'
                    }`}
                  />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {badgeCount !== undefined && badgeCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#3B82F6] text-white tabular-nums">
                          {badgeCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {!collapsed && (
        <div className="px-3 pt-4 border-t border-[var(--pn-border)] text-[11px] text-[var(--pn-text-secondary)]">
          <div className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
            {role === 'teacher' ? 'Instructor Portal' : 'Adaptive Engine Active'}
          </div>
          <p className="mt-0.5 leading-snug">
            {role === 'teacher'
              ? 'BKT analytics, graph validation & mentorship'
              : 'Bayesian Knowledge Tracing & Spaced Recall'}
          </p>
        </div>
      )}
    </div>
  );
};
