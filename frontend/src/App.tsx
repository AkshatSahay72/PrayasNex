import React, { useEffect, useState } from 'react';
import { AppShell, type BreadcrumbItem } from './components/AppShell';
import type { NavTab, StudentNavTab, TeacherNavTab } from './components/Sidebar';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { StudentOverviewPage } from './pages/StudentOverviewPage';
import { LearnPage } from './pages/LearnPage';
import { ConceptStudyPage } from './pages/ConceptStudyPage';
import { KnowledgeMapPage } from './pages/KnowledgeMapPage';
import { LectureStudioPage } from './pages/LectureStudioPage';
import { PracticeHubPage } from './pages/PracticeHubPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { ResultsPage } from './pages/ResultsPage';
import { VoicePracticePage } from './pages/VoicePracticePage';
import { MistakeBankPage } from './pages/MistakeBankPage';
import { SmartRevisionPage } from './pages/SmartRevisionPage';
import { NotesPage } from './pages/NotesPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { MyRoomsPage } from './pages/MyRoomsPage';
import { FindTeacherPage } from './pages/FindTeacherPage';
import { TodoPage } from './pages/TodoPage';
import { MyDoubtsPage } from './pages/MyDoubtsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { TeacherOverviewPage } from './pages/teacher/TeacherOverviewPage';
import { TeacherStudentsPage } from './pages/teacher/TeacherStudentsPage';
import { TeacherRoomsPage } from './pages/teacher/TeacherRoomsPage';
import { TeacherAssignmentsPage } from './pages/teacher/TeacherAssignmentsPage';
import { TeacherDoubtsPage } from './pages/teacher/TeacherDoubtsPage';
import { WidgetErrorBoundary } from './components/ui/WidgetErrorBoundary';
import { EmptyState } from './components/ui/EmptyState';
import { PrimaryButton } from './components/ui/Buttons';
import {
  TeacherBottlenecksPage,
  TeacherBroadcastPage,
  TeacherSuggestionsPage,
} from './pages/teacher/TeacherCurriculumOpsPages';
import {
  TeacherExportsPage,
  TeacherGraphValidationPage,
  TeacherSettingsPage,
  TeacherVoiceReviewPage,
} from './pages/teacher/TeacherReviewExportPages';
import { useAuth } from './context/AuthContext';
import type { AssessmentSubmissionResult } from './types';
import { BrandLogo } from './components/BrandLogo';

type ActiveView =
  | NavTab
  | 'study'
  | 'assessment'
  | 'results';

export const App: React.FC = () => {
  const { user, loading } = useAuth();

  // Public landing / auth state
  const [publicView, setPublicView] = useState<'landing' | 'auth'>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Authenticated workspace state
  const [currentTab, setCurrentTab] = useState<NavTab>('overview');
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [previousView, setPreviousView] = useState<ActiveView>('overview');
  const [activeConceptId, setActiveConceptId] = useState<string>('ml.optimization.gradient_descent');
  const [latestResult, setLatestResult] = useState<AssessmentSubmissionResult | null>(null);

  // Teacher inspected student id
  const [selectedTeacherStudentId, setSelectedTeacherStudentId] = useState<string | null>(null);
  const [routeForbidden, setRouteForbidden] = useState(false);

  const isTeacherRole = user?.role === 'teacher';

  const checkRouteAccess = (rawHashOrPath: string): { allowed: boolean; tab?: NavTab } => {
    const cleaned = rawHashOrPath.replace(/^#?\/?/, '').trim();
    if (!cleaned) return { allowed: true };
    const isTeacherRoute = cleaned.startsWith('teacher_') || cleaned.startsWith('teacher/') || cleaned === 'teacher';
    const isStudentRoute =
      cleaned.startsWith('student/') ||
      [
        'overview',
        'learning',
        'knowledge_map',
        'lectures',
        'practice',
        'voice_practice',
        'mistake_bank',
        'smart_revision',
        'my_notes',
        'achievements',
        'todo',
        'doubts',
        'my_rooms',
        'find_teacher',
        'settings',
      ].includes(cleaned);

    if (!isTeacherRole && isTeacherRoute) return { allowed: false };
    if (isTeacherRole && isStudentRoute) return { allowed: false };
    if (isTeacherRoute || isStudentRoute) return { allowed: true, tab: cleaned as NavTab };
    return { allowed: true };
  };

  useEffect(() => {
    const syncFromUrl = () => {
      if (!user) return;
      const target = window.location.hash || window.location.pathname;
      const res = checkRouteAccess(target);
      if (!res.allowed) {
        setRouteForbidden(true);
      } else {
        setRouteForbidden(false);
        if (res.tab) {
          setCurrentTab(res.tab);
          setActiveView(res.tab);
        }
      }
    };
    window.addEventListener('hashchange', syncFromUrl);
    return () => window.removeEventListener('hashchange', syncFromUrl);
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (user?.role === 'teacher') {
      const res = checkRouteAccess(window.location.hash || window.location.pathname);
      if (!res.allowed) {
        setRouteForbidden(true);
      } else {
        setRouteForbidden(false);
        setCurrentTab('teacher_overview');
        setActiveView('teacher_overview');
      }
    } else if (user) {
      const res = checkRouteAccess(window.location.hash || window.location.pathname);
      if (!res.allowed) {
        setRouteForbidden(true);
      } else {
        setRouteForbidden(false);
        setCurrentTab('overview');
        setActiveView('overview');
      }
    }
  }, [user?.id, user?.role]);

  const handleSelectTab = (tab: NavTab) => {
    const res = checkRouteAccess(tab);
    if (!res.allowed) {
      setRouteForbidden(true);
      return;
    }
    setRouteForbidden(false);
    setCurrentTab(tab);
    setPreviousView(activeView);
    setActiveView(tab);
    window.location.hash = `#/${tab}`;
  };

  const handleOpenConceptStudy = (conceptId: string) => {
    setActiveConceptId(conceptId);
    setPreviousView(activeView);
    setActiveView('study');
    setCurrentTab('learning');
  };

  const handleStartTest = (conceptId: string) => {
    setActiveConceptId(conceptId);
    setPreviousView(activeView);
    setActiveView('assessment');
    setCurrentTab('practice');
  };

  const handleCompleteAssessment = (result: AssessmentSubmissionResult) => {
    setLatestResult(result);
    setPreviousView('assessment');
    setActiveView('results');
    setCurrentTab('practice');
  };

  const handleReturnFromStudy = () => {
    if (previousView === 'knowledge_map' || previousView === 'overview' || previousView === 'mistake_bank') {
      setCurrentTab(previousView);
      setActiveView(previousView);
    } else {
      setCurrentTab('learning');
      setActiveView('learning');
    }
  };

  const handleCancelAssessment = () => {
    if (
      previousView === 'study' ||
      previousView === 'learning' ||
      previousView === 'knowledge_map' ||
      previousView === 'smart_revision' ||
      previousView === 'mistake_bank' ||
      previousView === 'overview'
    ) {
      if (previousView === 'study') {
        setCurrentTab('learning');
        setActiveView('study');
      } else {
        setCurrentTab(previousView);
        setActiveView(previousView);
      }
    } else {
      setCurrentTab('practice');
      setActiveView('practice');
    }
  };

  const getBreadcrumbs = (): BreadcrumbItem[] => {
    switch (activeView) {
      case 'overview':
        return [{ label: 'Overview' }];
      case 'learning':
        return [{ label: 'My Learning' }];
      case 'study':
        return [
          { label: 'My Learning', onClick: () => handleSelectTab('learning') },
          { label: 'Concept Study Guide' },
        ];
      case 'knowledge_map':
        return [{ label: 'Knowledge Map' }];
      case 'lectures':
        return [{ label: 'Lectures' }];
      case 'practice':
        return [{ label: 'Practice' }];
      case 'assessment':
        return [
          { label: 'Practice', onClick: () => handleSelectTab('practice') },
          { label: 'Assessment' },
        ];
      case 'results':
        return [
          { label: 'Practice', onClick: () => handleSelectTab('practice') },
          { label: 'Diagnostic Results' },
        ];
      case 'voice_practice':
        return [{ label: 'Voice Practice Studio' }];
      case 'mistake_bank':
        return [{ label: 'Mistake Bank' }];
      case 'smart_revision':
        return [{ label: 'Smart Revision' }];
      case 'my_notes':
        return [{ label: 'My Notes' }];
      case 'achievements':
        return [{ label: 'Achievements' }];
      case 'todo':
        return [{ label: 'To-Do' }];
      case 'doubts':
        return [{ label: 'My Doubts' }];
      case 'my_rooms':
        return [{ label: 'My Rooms' }];
      case 'find_teacher':
        return [{ label: 'Find a Teacher' }];
      case 'settings':
        return [{ label: 'Profile & Settings' }];
      case 'teacher_overview':
        return [{ label: 'Teacher Overview' }];
      case 'teacher_students':
        return [{ label: 'My Students' }];
      case 'teacher_progress':
        return [{ label: 'Student Progress' }];
      case 'teacher_bottlenecks':
        return [{ label: 'Class Bottlenecks' }];
      case 'teacher_suggestions':
        return [{ label: 'Concept Suggestions' }];
      case 'teacher_broadcast':
        return [{ label: 'Guidance Broadcast' }];
      case 'teacher_voice_review':
        return [{ label: 'Voice Review' }];
      case 'teacher_graph':
        return [{ label: 'Knowledge Graph Validation' }];
      case 'teacher_exports':
        return [{ label: 'Research Exports' }];
      case 'teacher_settings':
        return [{ label: 'Settings' }];
      case 'teacher_rooms':
        return [{ label: 'Rooms' }];
      case 'teacher_assignments':
        return [{ label: 'Assignments' }];
      case 'teacher_doubts':
        return [{ label: 'Doubts Inbox' }];
      default:
        return [];
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--pn-cream)] text-[var(--pn-text-secondary)] flex flex-col items-center justify-center gap-4">
        <BrandLogo size="lg" />
        <div className="text-sm font-medium">Loading your workspace...</div>
      </div>
    );
  }

  if (!user) {
    if (publicView === 'landing') {
      return (
        <LandingPage
          onGoToAuth={(mode) => {
            setAuthMode(mode);
            setPublicView('auth');
          }}
        />
      );
    }
    return (
      <AuthPage
        key={authMode}
        initialMode={authMode}
        onBackToLanding={() => setPublicView('landing')}
      />
    );
  }

  const isTeacher = user.role === 'teacher';

  return (
    <AppShell
      currentTab={currentTab}
      onSelectTab={handleSelectTab}
      onOpenConcept={handleOpenConceptStudy}
      breadcrumbs={getBreadcrumbs()}
    >
      {routeForbidden ? (
        <EmptyState
          title="403 — Access Denied"
          description="You do not have permission to view this role-restricted route."
          action={
            <PrimaryButton
              onClick={() => {
                setRouteForbidden(false);
                const homeTab: NavTab = isTeacher ? 'teacher_overview' : 'overview';
                window.location.hash = `#/${homeTab}`;
                setCurrentTab(homeTab);
                setActiveView(homeTab);
              }}
            >
              Return to Overview
            </PrimaryButton>
          }
        />
      ) : isTeacher ? (
        <>
          {activeView === 'teacher_overview' && (
            <TeacherOverviewPage
              onNavigateTab={(tab: TeacherNavTab) => handleSelectTab(tab)}
              onInspectStudent={(sid) => {
                setSelectedTeacherStudentId(sid);
                handleSelectTab('teacher_progress');
              }}
            />
          )}
          {activeView === 'teacher_students' && (
            <TeacherStudentsPage
              mode="roster"
              selectedStudentId={selectedTeacherStudentId}
              onSelectStudentId={setSelectedTeacherStudentId}
            />
          )}
          {activeView === 'teacher_progress' && (
            <TeacherStudentsPage
              mode="progress"
              selectedStudentId={selectedTeacherStudentId}
              onSelectStudentId={setSelectedTeacherStudentId}
            />
          )}
          {activeView === 'teacher_bottlenecks' && <TeacherBottlenecksPage />}
          {activeView === 'teacher_suggestions' && <TeacherSuggestionsPage />}
          {activeView === 'teacher_broadcast' && <TeacherBroadcastPage />}
          {activeView === 'teacher_voice_review' && <TeacherVoiceReviewPage />}
          {activeView === 'teacher_graph' && <TeacherGraphValidationPage />}
          {activeView === 'teacher_exports' && <TeacherExportsPage />}
          {activeView === 'teacher_settings' && <TeacherSettingsPage />}
          {activeView === 'teacher_rooms' && (
            <WidgetErrorBoundary title="Unable to load Teacher Rooms">
              <TeacherRoomsPage />
            </WidgetErrorBoundary>
          )}
          {activeView === 'teacher_assignments' && (
            <WidgetErrorBoundary title="Unable to load Assignments">
              <TeacherAssignmentsPage />
            </WidgetErrorBoundary>
          )}
          {activeView === 'teacher_doubts' && (
            <WidgetErrorBoundary title="Unable to load Doubts Inbox">
              <TeacherDoubtsPage />
            </WidgetErrorBoundary>
          )}
        </>
      ) : (
        <>
          {activeView === 'overview' && (
            <StudentOverviewPage
              onSelectConcept={handleOpenConceptStudy}
              onStartTest={handleStartTest}
              onNavigateTab={(tab: StudentNavTab) => handleSelectTab(tab)}
            />
          )}
          {activeView === 'learning' && (
            <LearnPage
              onSelectConcept={handleOpenConceptStudy}
              onStartTest={handleStartTest}
            />
          )}
          {activeView === 'study' && (
            <ConceptStudyPage
              conceptId={activeConceptId}
              onBack={handleReturnFromStudy}
              onStartTest={handleStartTest}
              onNavigatePrerequisite={handleOpenConceptStudy}
            />
          )}
          {activeView === 'knowledge_map' && (
            <KnowledgeMapPage
              onSelectConcept={handleOpenConceptStudy}
              onStartTest={handleStartTest}
            />
          )}
          {activeView === 'lectures' && (
            <LectureStudioPage
              onStartTest={handleStartTest}
              onOpenConceptStudy={handleOpenConceptStudy}
            />
          )}
          {activeView === 'practice' && (
            <PracticeHubPage
              onStartTest={handleStartTest}
              onSelectConcept={handleOpenConceptStudy}
            />
          )}
          {activeView === 'assessment' && (
            <AssessmentPage
              conceptId={activeConceptId}
              onCancel={handleCancelAssessment}
              onComplete={handleCompleteAssessment}
            />
          )}
          {activeView === 'results' && latestResult && (
            <ResultsPage
              result={latestResult}
              onRetake={handleStartTest}
              onReadNote={handleOpenConceptStudy}
              onReturnDashboard={() => handleSelectTab('overview')}
            />
          )}
          {activeView === 'voice_practice' && (
            <VoicePracticePage
              onSelectConcept={handleOpenConceptStudy}
              onStartTest={handleStartTest}
            />
          )}
          {activeView === 'mistake_bank' && (
            <MistakeBankPage
              onStartTest={handleStartTest}
              onSelectConcept={handleOpenConceptStudy}
            />
          )}
          {activeView === 'smart_revision' && (
            <SmartRevisionPage
              onStartTest={handleStartTest}
              onSelectConcept={handleOpenConceptStudy}
            />
          )}
          {activeView === 'my_notes' && (
            <NotesPage
              onStartTest={handleStartTest}
              onOpenLecture={() => handleSelectTab('lectures')}
            />
          )}
          {activeView === 'achievements' && <AchievementsPage />}
          {activeView === 'todo' && (
            <WidgetErrorBoundary title="Unable to load To-Do">
              <TodoPage onStartTest={handleStartTest} />
            </WidgetErrorBoundary>
          )}
          {activeView === 'doubts' && (
            <WidgetErrorBoundary title="Unable to load My Doubts">
              <MyDoubtsPage />
            </WidgetErrorBoundary>
          )}
          {activeView === 'my_rooms' && (
            <WidgetErrorBoundary title="Unable to load My Rooms">
              <MyRoomsPage />
            </WidgetErrorBoundary>
          )}
          {activeView === 'find_teacher' && (
            <WidgetErrorBoundary title="Unable to load Find a Teacher">
              <FindTeacherPage />
            </WidgetErrorBoundary>
          )}
          {activeView === 'settings' && <ProfileSettingsPage />}
        </>
      )}
    </AppShell>
  );
};

export default App;
