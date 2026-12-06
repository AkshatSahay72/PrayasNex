import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, GitBranch, Lightbulb, Megaphone, Send } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  ClassBottleneckItem,
  InspectedStudentDetail,
  KnowledgeGraphData,
  TeacherStudentRow,
} from '../../types';
import { DashboardCard, ProgressCard } from '../../components/ui/Cards';
import { PrimaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

export const TeacherBottlenecksPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const teacherId = user?.id || 'teacher-demo-1';

  const [bottlenecks, setBottlenecks] = useState<ClassBottleneckItem[]>([]);
  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [bns, g] = await Promise.all([
          apiClient.getClassBottlenecks().catch(() => []),
          apiClient.getKnowledgeGraph().catch(() => null),
        ]);
        if (!active) return;
        setBottlenecks(bns);
        setGraph(g);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const prereqMap = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!graph) return map;
    const nodeNames = new Map(graph.nodes.map((n) => [n.id, n.name]));
    graph.edges.forEach((e) => {
      const list = map.get(e.target) || [];
      list.push(nodeNames.get(e.source) || e.source);
      map.set(e.target, list);
    });
    return map;
  }, [graph]);

  const handleQuickNotify = async (b: ClassBottleneckItem) => {
    setNotifyingId(b.concept_id);
    try {
      const res = await apiClient.broadcastSuggestion({
        teacher_id: teacherId,
        concept_id: b.concept_id,
        message: `Class focus: please review ${b.concept_name} study notes and complete its practice quiz.`,
      });
      showToast(`Notified ${res.students_notified} struggling student(s)`, {
        description: b.concept_name,
        variant: 'success',
      });
    } catch (err: any) {
      showToast('Broadcast failed', { description: err?.message, variant: 'error' });
    } finally {
      setNotifyingId(null);
    }
  };

  if (loading) return <LoadingSkeleton cards={0} rows={4} />;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Class-Wide Mastery Diagnostics
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Class Bottlenecks
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Identify concepts with the lowest average mastery, inspect prerequisite dependencies, and notify struggling learners directly.
        </p>
      </header>

      {bottlenecks.length === 0 ? (
        <EmptyState
          bookAccent={false}
          icon={<AlertTriangle className="w-6 h-6" />}
          title="No bottleneck data recorded yet"
          description="Class bottlenecks will populate automatically as students attempt concepts."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {bottlenecks.map((b) => {
            const avgPct = Math.round(b.average_mastery * 100);
            const prereqs = prereqMap.get(b.concept_id) || [];
            return (
              <DashboardCard key={b.concept_id} hoverable>
                <div className="space-y-4">
                  <ProgressCard
                    title={b.concept_name}
                    subtitle={`${b.struggling_count} of ${b.students_tracked} students below 70% mastery`}
                    percent={avgPct}
                    barColor={avgPct < 50 ? 'red' : avgPct < 75 ? 'amber' : 'green'}
                  />

                  {prereqs.length > 0 && (
                    <div className="p-3 rounded-xl bg-[var(--pn-peach)] border border-[#E5A13B]/25 text-xs flex items-center gap-2 text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      <GitBranch className="w-4 h-4 text-[#C27803] shrink-0" />
                      <span>
                        Prerequisite gap risk: <strong>{prereqs.join(', ')}</strong>
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-[var(--pn-text-secondary)] tabular-nums">
                      Tracked across {b.students_tracked} student{b.students_tracked === 1 ? '' : 's'}
                    </span>
                    <PrimaryButton
                      size="sm"
                      loading={notifyingId === b.concept_id}
                      onClick={() => handleQuickNotify(b)}
                    >
                      Notify Struggling Students
                    </PrimaryButton>
                  </div>
                </div>
              </DashboardCard>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const TeacherSuggestionsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const teacherId = user?.id || 'teacher-demo-1';

  const [students, setStudents] = useState<TeacherStudentRow[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [inspected, setInspected] = useState<InspectedStudentDetail | null>(null);
  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [conceptId, setConceptId] = useState<string>('');
  const [priority, setPriority] = useState<'high' | 'normal'>('high');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [stus, g] = await Promise.all([
          apiClient.getTeacherStudents().catch(() => []),
          apiClient.getKnowledgeGraph().catch(() => null),
        ]);
        if (!active) return;
        setStudents(stus);
        setGraph(g);
        if (g?.nodes[0]) setConceptId(g.nodes[0].id);
        if (stus[0]) {
          setSelectedStudentId(stus[0].id);
          const detail = await apiClient.inspectStudent(stus[0].id).catch(() => null);
          if (active) setInspected(detail);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectStudent = async (sid: string) => {
    setSelectedStudentId(sid);
    const detail = await apiClient.inspectStudent(sid).catch(() => null);
    setInspected(detail);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !conceptId || !message.trim()) return;
    setSending(true);
    try {
      await apiClient.createTeacherSuggestion({
        teacher_id: teacherId,
        student_id: selectedStudentId,
        concept_id: conceptId,
        message: message.trim(),
        priority,
      });
      setMessage('');
      const detail = await apiClient.inspectStudent(selectedStudentId).catch(() => null);
      setInspected(detail);
      showToast('Concept suggestion sent', { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to send suggestion', { description: err?.message, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  if (loading) return <LoadingSkeleton cards={0} rows={3} />;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Targeted Student Mentorship
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Concept Suggestions
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Send individualized concept recommendations to specific students and track whether they have completed them.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <DashboardCard title="Compose Suggestion" className="lg:col-span-6">
          <form onSubmit={handleSend} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Student</label>
              <select
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1.5">Concept</label>
                <select
                  value={conceptId}
                  onChange={(e) => setConceptId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                >
                  {(graph?.nodes || []).map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'high' | 'normal')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                >
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Guidance Message</label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Recommend which study note, lecture clip, or prerequisite to focus on..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
              />
            </div>

            <PrimaryButton
              type="submit"
              loading={sending}
              leftIcon={<Send className="w-4 h-4" />}
              disabled={!selectedStudentId || !conceptId}
            >
              Send Concept Suggestion
            </PrimaryButton>
          </form>
        </DashboardCard>

        <DashboardCard
          title={inspected ? `Suggestions for ${inspected.student.name}` : 'Suggestion History'}
          className="lg:col-span-6"
        >
          {!inspected || inspected.suggestions.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<Lightbulb className="w-5 h-5" />}
              title="No suggestions sent to this student"
              description="Send a targeted suggestion using the form on the left."
            />
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {inspected.suggestions.map((sg) => (
                <div
                  key={sg.id}
                  className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {sg.concept_name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        sg.is_completed
                          ? 'bg-[var(--pn-mint)] text-[#12784E]'
                          : 'bg-[var(--pn-peach)] text-[#B45309]'
                      }`}
                    >
                      {sg.is_completed ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </>
                      ) : (
                        `${sg.priority.toUpperCase()} · Pending`
                      )}
                    </span>
                  </div>
                  <p className="text-[var(--pn-text-secondary)] leading-relaxed">{sg.message}</p>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>
    </div>
  );
};

export const TeacherBroadcastPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const teacherId = user?.id || 'teacher-demo-1';

  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [bottlenecks, setBottlenecks] = useState<ClassBottleneckItem[]>([]);
  const [conceptId, setConceptId] = useState('');
  const [threshold, setThreshold] = useState(0.75);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<{ concept_id: string; students_notified: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getKnowledgeGraph().catch(() => null),
      apiClient.getClassBottlenecks().catch(() => []),
    ])
      .then(([g, bns]) => {
        if (!active) return;
        setGraph(g);
        setBottlenecks(bns);
        if (bns[0]?.concept_id) setConceptId(bns[0].concept_id);
        else if (g?.nodes[0]?.id) setConceptId(g.nodes[0].id);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conceptId || !message.trim()) return;
    setSending(true);
    try {
      const res = await apiClient.broadcastSuggestion({
        teacher_id: teacherId,
        concept_id: conceptId,
        message: message.trim(),
        mastery_threshold: threshold,
      });
      setLastResult(res);
      setMessage('');
      showToast(`Broadcast delivered to ${res.students_notified} student(s)`, { variant: 'success' });
    } catch (err: any) {
      showToast('Broadcast failed', { description: err?.message, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  if (loading) return <LoadingSkeleton cards={0} rows={3} />;

  const matchingBn = bottlenecks.find((b) => b.concept_id === conceptId);

  return (
    <div className="space-y-7 max-w-3xl">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Targeted Cohort Messaging
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Guidance Broadcast
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Send a high-priority guidance notification to every student whose mastery on a concept is below your chosen threshold.
        </p>
      </header>

      <DashboardCard title="Broadcast Guidance Message">
        <form onSubmit={handleBroadcast} className="space-y-5 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Target Concept</label>
            <select
              value={conceptId}
              onChange={(e) => setConceptId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            >
              {(graph?.nodes || []).map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
              <span>Notify students below mastery threshold</span>
              <span className="tabular-nums text-[#3B82F6]">{Math.round(threshold * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-[#3B82F6]"
            />
            {matchingBn && (
              <p className="text-xs text-[var(--pn-text-secondary)] mt-1 tabular-nums">
                Current class average on {matchingBn.concept_name}:{' '}
                <strong>{Math.round(matchingBn.average_mastery * 100)}%</strong> ({matchingBn.struggling_count} below 70%).
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Guidance Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g., Before our next session, watch the targeted clip and complete a 5-question practice check."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
            />
          </div>

          <PrimaryButton
            type="submit"
            loading={sending}
            leftIcon={<Megaphone className="w-4 h-4" />}
            disabled={!conceptId}
          >
            Send Guidance Broadcast
          </PrimaryButton>

          {lastResult && (
            <div className="p-3.5 rounded-xl bg-[var(--pn-mint)] border border-[#16A36A]/30 text-xs text-[#12784E] dark:text-[#4ADE80] font-semibold">
              Delivered high-priority guidance to {lastResult.students_notified} student(s).
            </div>
          )}
        </form>
      </DashboardCard>
    </div>
  );
};
