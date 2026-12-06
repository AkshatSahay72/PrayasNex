import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Zap } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { SubjectDetail } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { SearchBar } from '../components/ui/SearchBar';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface PracticeHubPageProps {
  onStartTest: (conceptId: string) => void;
  onSelectConcept: (conceptId: string) => void;
}

export const PracticeHubPage: React.FC<PracticeHubPageProps> = ({
  onStartTest,
  onSelectConcept,
}) => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiClient
      .getSubjects(studentId)
      .then((data) => {
        if (active) setSubjects(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studentId]);

  if (loading) {
    return <LoadingSkeleton cards={0} rows={4} />;
  }

  const allConcepts = subjects.flatMap((s) =>
    s.topics.flatMap((t) =>
      t.concepts.map((c) => ({
        ...c,
        subjectName: s.name,
        topicName: t.name,
      }))
    )
  );

  const filtered = allConcepts.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.topicName.toLowerCase().includes(q) ||
      c.subjectName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Secure Diagnostic Assessments
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Practice Arena
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Select a concept to start a distraction-free MCQ check. Answers remain hidden until you submit, and every attempt updates your Bayesian Knowledge Tracing mastery.
          </p>
        </div>

        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search concepts to practice..."
          className="w-full sm:w-72"
        />
      </header>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching concepts found"
          description="Try clearing your search or create new curriculum concepts under My Learning."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <DashboardCard key={c.id} hoverable>
              <div className="flex flex-col justify-between h-full space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--pn-text-secondary)]">
                    <span className="truncate font-medium">
                      {c.subjectName} · {c.topicName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] tabular-nums shrink-0">
                      {c.questions_count} MCQs
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                    {c.name}
                  </h3>
                  {c.description && (
                    <p className="text-xs text-[var(--pn-text-secondary)] line-clamp-2 leading-relaxed">
                      {c.description}
                    </p>
                  )}
                  <MasteryBadge status={c.student_status} mastery={c.student_mastery} />
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--pn-border)]">
                  <PrimaryButton
                    size="sm"
                    className="flex-1"
                    disabled={c.questions_count === 0}
                    onClick={() => onStartTest(c.id)}
                    leftIcon={<Zap className="w-3.5 h-3.5" />}
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    {c.questions_count === 0 ? 'No MCQs Yet' : 'Start Quiz'}
                  </PrimaryButton>
                  <SecondaryButton
                    size="sm"
                    onClick={() => onSelectConcept(c.id)}
                    leftIcon={<BookOpen className="w-3.5 h-3.5" />}
                  >
                    Study
                  </SecondaryButton>
                </div>
              </div>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
};
