import React, { useEffect, useState } from 'react';
import { AppShell, type NavTab, type BreadcrumbItem } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { LearnPage } from './pages/LearnPage';
import { ConceptStudyPage } from './pages/ConceptStudyPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { ResultsPage } from './pages/ResultsPage';
import { ProgressPage } from './pages/ProgressPage';
import { QualityInspectorPage } from './pages/QualityInspectorPage';
import { LectureStudioPage } from './pages/LectureStudioPage';
import { TeacherGraphPage } from './pages/TeacherGraphPage';
import { NotesPage } from './pages/NotesPage';
import { AuthPage } from './pages/AuthPage';
import { useAuth } from './context/AuthContext';
import type { AssessmentSubmissionResult } from './types';

type ActiveView =
  | 'home'
  | 'lecture'
  | 'notes'
  | 'learn'
  | 'study'
  | 'assessment'
  | 'results'
  | 'progress'
  | 'teacher'
  | 'inspector';

export const App: React.FC = () => {
  const { user, loading } = useAuth();
  const [currentTab, setCurrentTab] = useState<NavTab>('home');
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [previousView, setPreviousView] = useState<ActiveView>('home');
  const [activeConceptId, setActiveConceptId] = useState<string>('ml.optimization.gradient_descent');
  const [latestResult, setLatestResult] = useState<AssessmentSubmissionResult | null>(null);

  useEffect(() => {
    if (user?.role === 'teacher') {
      setCurrentTab('teacher');
      setActiveView('teacher');
    } else if (user) {
      setCurrentTab('home');
      setActiveView('home');
    }
  }, [user?.id, user?.role]);

  const handleSelectTab = (tab: NavTab) => {
    setCurrentTab(tab);
    setPreviousView(activeView);
    if (tab === 'practice') {
      setActiveView('assessment');
    } else {
      setActiveView(tab);
    }
  };

  const handleOpenConceptStudy = (conceptId: string) => {
    setActiveConceptId(conceptId);
    setPreviousView(activeView);
    setActiveView('study');
    setCurrentTab('learn');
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

  const handleReturnHome = () => {
    setCurrentTab('home');
    setActiveView('home');
  };

  const handleReturnFromStudy = () => {
    if (previousView === 'learn') {
      setCurrentTab('learn');
      setActiveView('learn');
    } else {
      setCurrentTab('learn');
      setActiveView('learn');
    }
  };

  const handleCancelAssessment = () => {
    if (previousView === 'study') {
      setCurrentTab('learn');
      setActiveView('study');
    } else if (previousView === 'learn') {
      setCurrentTab('learn');
      setActiveView('learn');
    } else {
      setCurrentTab('home');
      setActiveView('home');
    }
  };

  const getBreadcrumbs = (): BreadcrumbItem[] => {
    switch (activeView) {
      case 'home':
        return [];
      case 'lecture':
        return [{ label: 'Lecture Clips' }];
      case 'notes':
        return [{ label: 'Study Notes' }];
      case 'learn':
        return [{ label: 'Curriculum & Learn' }];
      case 'study':
        return [
          { label: 'Curriculum & Learn', onClick: () => handleSelectTab('learn') },
          { label: 'Concept Study Guide' }
        ];
      case 'assessment':
        return [
          { label: 'Practice & Assess', onClick: () => handleSelectTab('practice') },
          { label: 'Concept Assessment' }
        ];
      case 'results':
        return [
          { label: 'Practice & Assess', onClick: () => handleSelectTab('practice') },
          { label: 'Assessment Diagnostic Results' }
        ];
      case 'progress':
        return [{ label: 'Progress & Analytics' }];
      case 'teacher':
        return [{ label: 'Knowledge Graph & Teacher Dashboard' }];
      case 'inspector':
        return [{ label: 'Quality Inspector' }];
      default:
        return [];
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0D0E] text-[#8c96a8] flex items-center justify-center text-sm">
        Loading session...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <AppShell
      currentTab={currentTab}
      onSelectTab={handleSelectTab}
      breadcrumbs={getBreadcrumbs()}
    >
      {activeView === 'home' && (
        <DashboardPage
          onSelectConcept={handleOpenConceptStudy}
          onStartTest={handleStartTest}
          onBrowseLearn={() => handleSelectTab('learn')}
        />
      )}

      {activeView === 'lecture' && (
        <LectureStudioPage
          onStartTest={handleStartTest}
          onOpenConceptStudy={handleOpenConceptStudy}
        />
      )}

      {activeView === 'notes' && (
        <NotesPage
          onStartTest={handleStartTest}
          onOpenLecture={() => handleSelectTab('lecture')}
        />
      )}

      {activeView === 'learn' && (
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
          onNavigatePrerequisite={(prereqId) => handleOpenConceptStudy(prereqId)}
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
          onReturnDashboard={handleReturnHome}
        />
      )}

      {activeView === 'progress' && (
        <ProgressPage
          onSelectConcept={handleOpenConceptStudy}
          onStartTest={handleStartTest}
        />
      )}

      {activeView === 'teacher' && (
        <TeacherGraphPage onStartTest={handleStartTest} />
      )}

      {activeView === 'inspector' && <QualityInspectorPage />}
    </AppShell>
  );
};

export default App;
