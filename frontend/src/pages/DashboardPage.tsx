import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { StudentDashboard } from '../types';

interface DashboardPageProps {
  onSelectConcept: (conceptId: string) => void;
  onStartTest: (conceptId: string) => void;
  onBrowseLearn: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onSelectConcept,
  onStartTest,
  onBrowseLearn
}) => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [gamification, setGamification] = useState<any>(null);
  const [mentors, setMentors] = useState<{ id: string; name: string; email: string }[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [dueReviews, setDueReviews] = useState<any[]>([]);
  const [selectedMentorId, setSelectedMentorId] = useState<string>(user?.assigned_teacher_id || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const [data, gam, mList, sugs, due] = await Promise.all([
          apiClient.getDashboard(studentId),
          apiClient.getGamification(studentId).catch(() => null),
          apiClient.getMentors().catch(() => []),
          apiClient.getStudentSuggestions(studentId).catch(() => []),
          apiClient.getDueReviews(studentId).catch(() => []),
        ]);
        if (isMounted) {
          setDashboard(data);
          setGamification(gam);
          setMentors(mList);
          setSuggestions(sugs);
          setDueReviews(due);
        }
      } catch (err: any) {
        if (isMounted) setError(err.message || 'Failed to load dashboard.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => { isMounted = false; };
  }, [studentId]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-[#141416] rounded border border-[#27272A]" />
        <div className="h-40 bg-[#141416] rounded border border-[#27272A]" />
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="p-6 rounded-lg bg-[#141416] border border-[#27272A] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#FCA5A5]">
          <AlertTriangle className="w-4 h-4" /> Unable to load your guide
        </div>
        <p className="text-xs text-[#A1A1AA]">{error}</p>
      </div>
    );
  }

  const masteryPct = Math.min(
    100,
    Math.round(dashboard.overall_mastery > 1 ? dashboard.overall_mastery : dashboard.overall_mastery * 100)
  );
  const rec = dashboard.active_recommendation;

  return (
    <div className="space-y-7">
      {/* Header + Compact Tabular Summary */}
      <section className="border-b border-[#27272A] pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Personal Guide
          </p>
          <h1 className="text-3xl font-semibold text-[#FAFAFA]">
            Welcome back, {dashboard.student_name}
          </h1>
          <p className="text-sm text-[#A1A1AA] max-w-[65ch]">
            Focus only on the concepts that need work. Every attempt and resolved mistake adds to your learning progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 border border-[#27272A] rounded-lg bg-[#141416] px-5 py-3 tabular-nums">
          <div>
            <div className="text-[11px] text-[#71717A] uppercase tracking-wider">Mastery</div>
            <div className="text-lg font-semibold text-[#FAFAFA]">{masteryPct}%</div>
          </div>
          <div className="h-8 w-px bg-[#27272A]" />
          <div>
            <div className="text-[11px] text-[#71717A] uppercase tracking-wider">Attempts</div>
            <div className="text-lg font-semibold text-[#FAFAFA]">{dashboard.total_attempts}</div>
          </div>
          {gamification && (
            <>
              <div className="h-8 w-px bg-[#27272A]" />
              <div>
                <div className="text-[11px] text-[#71717A] uppercase tracking-wider">
                  Level {gamification.level}
                </div>
                <div className="text-lg font-semibold text-[#FAFAFA]">{gamification.xp} XP</div>
              </div>
              <div className="h-8 w-px bg-[#27272A]" />
              <div>
                <div className="text-[11px] text-[#71717A] uppercase tracking-wider">Mistakes Fixed</div>
                <div className="text-lg font-semibold text-[#FAFAFA]">
                  {gamification.mistakes_learned_from}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Asymmetric Split: Recommended Next Step (7 cols) + Growth & Mentor (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Recommended Next Step */}
        <div className="lg:col-span-7 border border-[#27272A] rounded-lg bg-[#141416] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
              Recommended Next Step
            </span>
            {rec && (
              <span className="text-xs px-2 py-0.5 rounded border border-[#27272A] bg-[#0D0D0E] text-[#A1A1AA] capitalize">
                {rec.status.replace('_', ' ')}
              </span>
            )}
          </div>

          {rec ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-[#FAFAFA]">{rec.title}</h2>
              <p className="text-sm text-[#A1A1AA] max-w-[65ch]">{rec.recommendation}</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => onSelectConcept(rec.prerequisite_concept_id || rec.concept_id)}
                  className="px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  Open Study Guide <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onStartTest(rec.concept_id)}
                  className="px-4 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] hover:border-[#3F3F46] text-[#FAFAFA] text-xs font-medium"
                >
                  Practice Questions
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#A1A1AA]">Browse the curriculum to pick your first topic.</p>
              <button
                onClick={onBrowseLearn}
                className="px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
              >
                Browse Curriculum
              </button>
            </div>
          )}
        </div>

        {/* Mentor Guidance & Badges */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border border-[#27272A] rounded-lg bg-[#141416] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                Assigned Mentor
              </span>
              {mentors.length > 0 && (
                <select
                  value={selectedMentorId}
                  onChange={async (e) => {
                    const tid = e.target.value;
                    setSelectedMentorId(tid);
                    if (tid) await apiClient.assignMentor(studentId, tid);
                  }}
                  className="px-2 py-1 rounded bg-[#0D0D0E] border border-[#27272A] text-xs text-[#FAFAFA]"
                >
                  <option value="">Select mentor...</option>
                  {mentors.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              )}
            </div>

            {suggestions.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">No pending guidance from your mentor.</p>
            ) : (
              <div className="space-y-2.5">
                {suggestions.slice(0, 3).map((sg) => (
                  <div
                    key={sg.id}
                    className={`p-3 rounded-md border border-[#27272A] bg-[#0D0D0E] text-xs space-y-2 ${
                      sg.is_completed ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="font-medium text-[#FAFAFA]">
                      {sg.concept_name} <span className="text-[#71717A]">· {sg.teacher_name}</span>
                    </div>
                    <p className="text-[#A1A1AA]">{sg.message}</p>
                    {!sg.is_completed && (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => onSelectConcept(sg.concept_id)}
                          className="text-[#2563EB] hover:underline font-medium"
                        >
                          Open Concept
                        </button>
                        <button
                          onClick={async () => {
                            await apiClient.completeSuggestion(sg.id);
                            setSuggestions((prev) =>
                              prev.map((x) => (x.id === sg.id ? { ...x, is_completed: true } : x))
                            );
                          }}
                          className="text-[#A1A1AA] hover:text-[#FAFAFA] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Mark Done (+20 XP)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {gamification && (
            <div className="border border-[#27272A] rounded-lg bg-[#141416] p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium uppercase tracking-wider text-[#71717A]">Milestones</span>
                <span className="tabular-nums text-[#A1A1AA]">
                  {gamification.xp_into_level} / {gamification.xp_for_next_level} XP
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#0D0D0E] overflow-hidden">
                <div
                  className="h-full bg-[#2563EB]"
                  style={{
                    width: `${Math.min(100, Math.round((gamification.xp_into_level / gamification.xp_for_next_level) * 100))}%`
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {gamification.badges?.map((b: any) => (
                  <span
                    key={b.id}
                    title={b.description}
                    className={`px-2 py-0.5 rounded text-[11px] border ${
                      b.unlocked
                        ? 'bg-[#1A1A1E] border-[#3F3F46] text-[#FAFAFA]'
                        : 'bg-[#0D0D0E] border-[#27272A] text-[#71717A]'
                    }`}
                  >
                    {b.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Spaced Repetition: Due for Quick Recall */}
      {dueReviews.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#FAFAFA]">Due for Quick Recall</h2>
            <span className="text-xs text-[#71717A] tabular-nums">{dueReviews.length} concepts</span>
          </div>
          <div className="border border-[#27272A] rounded-lg bg-[#141416] divide-y divide-[#27272A]">
            {dueReviews.map((item) => (
              <div key={item.concept_id} className="p-3.5 flex items-center justify-between gap-4 text-xs tabular-nums">
                <div>
                  <span className="font-medium text-[#FAFAFA]">{item.concept_name}</span>
                  <span className="text-[#71717A] ml-2">
                    Interval: {item.review_interval_days}d · Mastery: {Math.round(item.mastery * 100)}%
                  </span>
                </div>
                <button
                  onClick={() => onStartTest(item.concept_id)}
                  className="px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium shrink-0"
                >
                  Quick Recall
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Clean Data Table: Concept Mastery Breakdown */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#FAFAFA]">Concept Mastery</h2>
          <button
            onClick={onBrowseLearn}
            className="text-xs text-[#2563EB] hover:underline font-medium"
          >
            View full curriculum
          </button>
        </div>

        <div className="border border-[#27272A] rounded-lg bg-[#141416] overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-[#27272A] text-[#71717A] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 font-medium">Concept</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Mastery</th>
                <th className="py-3 px-4 font-medium">Attempts</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272A]">
              {dashboard.all_progress.map((item) => {
                const pct = Math.round(item.mastery_score > 1 ? item.mastery_score : item.mastery_score * 100);
                return (
                  <tr key={item.concept_id} className="hover:bg-[#1A1A1E]">
                    <td className="py-3 px-4 font-medium text-[#FAFAFA]">{item.concept_name}</td>
                    <td className="py-3 px-4 text-[#A1A1AA] capitalize">{item.status.replace('_', ' ')}</td>
                    <td className="py-3 px-4 text-[#FAFAFA]">{pct}%</td>
                    <td className="py-3 px-4 text-[#A1A1AA]">{item.attempts_count}</td>
                    <td className="py-3 px-4 text-right space-x-3">
                      <button
                        onClick={() => onSelectConcept(item.concept_id)}
                        className="text-[#A1A1AA] hover:text-[#FAFAFA]"
                      >
                        Notes
                      </button>
                      <button
                        onClick={() => onStartTest(item.concept_id)}
                        className="text-[#2563EB] hover:underline font-medium"
                      >
                        Practice
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
