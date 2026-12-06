import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileJson, FileSpreadsheet, Mic, Moon, ShieldAlert, Sun } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import type {
  KnowledgeGraphData,
  KnowledgeGraphNode,
  TeacherOverviewData,
  TeacherVoiceItem,
} from '../../types';
import { DashboardCard } from '../../components/ui/Cards';
import { KnowledgeGraph } from '../../components/ui/KnowledgeGraph';
import { PrimaryButton, SecondaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { QualityInspectorPage } from '../QualityInspectorPage';

export const TeacherVoiceReviewPage: React.FC = () => {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<TeacherOverviewData | null>(null);
  const [filterMode, setFilterMode] = useState<'flagged' | 'all'>('flagged');
  const [overrideScores, setOverrideScores] = useState<Record<string, string>>({});
  const [overrideNotes, setOverrideNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const ov = await apiClient.getTeacherOverview();
      setOverview(ov);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOverride = async (v: TeacherVoiceItem) => {
    const raw = parseFloat(overrideScores[v.id] ?? String(v.academic_score));
    if (Number.isNaN(raw)) return;
    const clamped = Math.max(0, Math.min(1, raw));
    setSavingId(v.id);
    try {
      await apiClient.overrideVoiceScore(v.id, {
        academic_score: clamped,
        teacher_notes: overrideNotes[v.id]?.trim() || 'Reviewed and verified by instructor',
      });
      showToast('Academic voice score updated', { variant: 'success' });
      await loadData();
    } catch (err: any) {
      showToast('Failed to override score', { description: err?.message, variant: 'error' });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <LoadingSkeleton cards={0} rows={4} />;
  if (!overview) return null;

  const list =
    filterMode === 'flagged'
      ? overview.flagged_voice_responses
      : overview.recent_voice_responses;

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Human-in-the-Loop Voice Moderation
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Voice Review
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Inspect flagged low-confidence ASR submissions, compare academic vs. communication scores, and override academic grades fairly.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs">
          <button
            type="button"
            onClick={() => setFilterMode('flagged')}
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              filterMode === 'flagged'
                ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                : 'text-[var(--pn-text-secondary)]'
            }`}
          >
            Flagged ({overview.flagged_voice_responses.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold ${
              filterMode === 'all'
                ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                : 'text-[var(--pn-text-secondary)]'
            }`}
          >
            Recent ({overview.recent_voice_responses.length})
          </button>
        </div>
      </header>

      {list.length === 0 ? (
        <EmptyState
          bookAccent={false}
          icon={<Mic className="w-6 h-6" />}
          title={filterMode === 'flagged' ? 'No flagged voice submissions' : 'No voice responses yet'}
          description="Low-confidence ASR responses or abstentions appear here for instructor review."
        />
      ) : (
        <div className="space-y-4">
          {list.map((v) => (
            <DashboardCard key={v.id}>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {v.concept_name}
                    </span>
                    <span className="text-xs text-[var(--pn-text-secondary)] tabular-nums">
                      Student: {v.student_id} · ASR Conf: {Math.round(v.asr_confidence * 100)}%
                    </span>
                    {(v.abstained || v.needs_human_review) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-peach)] text-[#B45309]">
                        <ShieldAlert className="w-3 h-3" /> Needs Review
                      </span>
                    )}
                    {v.teacher_override_academic !== null && v.teacher_override_academic !== undefined && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-mint)] text-[#12784E]">
                        <CheckCircle2 className="w-3 h-3" /> Overridden
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--pn-sky)] text-[#1D4ED8] dark:text-[#7CAEFF]">
                      Academic: {Math.round(v.academic_score * 100)}%
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--pn-lavender)] text-[#6D28D9] dark:text-[#C4B5FD]">
                      Communication: {Math.round(v.communication_score * 100)}%
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)] italic">
                  &ldquo;{v.transcript || '(empty transcript)'}&rdquo;
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
                  <div className="sm:col-span-3">
                    <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">
                      Override Academic (0–1)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      value={overrideScores[v.id] ?? String(v.academic_score)}
                      onChange={(e) =>
                        setOverrideScores((prev) => ({ ...prev, [v.id]: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)] tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="block font-semibold text-[var(--pn-text-secondary)] mb-1">
                      Instructor Notes
                    </label>
                    <input
                      type="text"
                      value={overrideNotes[v.id] ?? (v.teacher_notes || '')}
                      onChange={(e) =>
                        setOverrideNotes((prev) => ({ ...prev, [v.id]: e.target.value }))
                      }
                      placeholder="Optional feedback for student..."
                      className="w-full px-3 py-2 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <PrimaryButton
                      size="sm"
                      className="w-full"
                      loading={savingId === v.id}
                      onClick={() => handleOverride(v)}
                    >
                      Save Score
                    </PrimaryButton>
                  </div>
                </div>
              </div>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
};

export const TeacherGraphValidationPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraphNode | null>(null);
  const [edgeWeights, setEdgeWeights] = useState<Record<string, string>>({});
  const [savingEdgeId, setSavingEdgeId] = useState<string | null>(null);
  const [tab, setTab] = useState<'graph' | 'quality'>('graph');
  const [loading, setLoading] = useState(true);

  const loadGraph = async () => {
    try {
      setLoading(true);
      const g = await apiClient.getKnowledgeGraph();
      setGraph(g);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph();
  }, []);

  const handleToggleValidate = async (
    edgeId: string,
    currentValidated: boolean,
    currentWeight: number
  ) => {
    const parsed = parseFloat(edgeWeights[edgeId] ?? String(currentWeight));
    const finalWeight = Number.isNaN(parsed) ? currentWeight : Math.max(0, Math.min(1, parsed));
    setSavingEdgeId(edgeId);
    try {
      await apiClient.validatePrerequisiteEdge(edgeId, {
        weight: finalWeight,
        is_expert_validated: !currentValidated,
        validated_by: user?.name || 'Instructor Review',
      });
      showToast('Prerequisite edge updated', { variant: 'success' });
      await loadGraph();
    } catch (err: any) {
      showToast('Failed to update edge', { description: err?.message, variant: 'error' });
    } finally {
      setSavingEdgeId(null);
    }
  };

  if (loading) return <LoadingSkeleton cards={0} rows={4} />;

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Curriculum Integrity
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Knowledge Graph Validation
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Inspect prerequisite edges, calibrate dependency weights in [0, 1], and validate AI-generated MCQs.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs">
          <button
            type="button"
            onClick={() => setTab('graph')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold ${
              tab === 'graph'
                ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                : 'text-[var(--pn-text-secondary)]'
            }`}
          >
            Prerequisite Graph
          </button>
          <button
            type="button"
            onClick={() => setTab('quality')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold ${
              tab === 'quality'
                ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[#F1F5F9] shadow-[var(--pn-shadow-sm)]'
                : 'text-[var(--pn-text-secondary)]'
            }`}
          >
            Question Quality Validator
          </button>
        </div>
      </header>

      {tab === 'quality' ? (
        <QualityInspectorPage />
      ) : graph ? (
        <div className="space-y-6">
          <KnowledgeGraph
            data={graph}
            selectedNodeId={selectedNode?.id}
            onSelectNode={setSelectedNode}
            heightClass="h-[420px]"
          />

          <DashboardCard
            title="Prerequisite Edges & Weight Calibration"
            subtitle={`${graph.edges.length} directed prerequisite edges`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-[var(--pn-border)] text-[var(--pn-text-secondary)] uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Prerequisite</th>
                    <th className="py-3 px-4 font-semibold">Target Concept</th>
                    <th className="py-3 px-4 font-semibold">Weight (0–1)</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pn-border)]">
                  {graph.edges.map((e) => (
                    <tr key={e.id} className="hover:bg-[var(--pn-surface-subtle)]/50">
                      <td className="py-3 px-4 font-medium text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {graph.nodes.find((n) => n.id === e.source)?.name || e.source}
                      </td>
                      <td className="py-3 px-4 font-medium text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {graph.nodes.find((n) => n.id === e.target)?.name || e.target}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="1"
                          value={edgeWeights[e.id] ?? String(e.weight)}
                          onChange={(ev) =>
                            setEdgeWeights((prev) => ({ ...prev, [e.id]: ev.target.value }))
                          }
                          className="w-20 px-2.5 py-1.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-[var(--pn-text)]"
                        />
                      </td>
                      <td className="py-3 px-4">
                        {e.is_expert_validated ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-mint)] text-[#12784E]">
                            Verified ({e.validated_by || 'Expert'})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pn-peach)] text-[#B45309]">
                            Pending Review
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <SecondaryButton
                          size="sm"
                          loading={savingEdgeId === e.id}
                          onClick={() =>
                            handleToggleValidate(e.id, e.is_expert_validated, e.weight)
                          }
                        >
                          {e.is_expert_validated ? 'Unverify / Save' : 'Verify & Save'}
                        </SecondaryButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DashboardCard>
        </div>
      ) : null}
    </div>
  );
};

export const TeacherExportsPage: React.FC = () => {
  const [preview, setPreview] = useState<{ count: number; records: Record<string, unknown>[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiClient
      .getResearchExportJson()
      .then((res) => {
        if (active) setPreview(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSkeleton cards={0} rows={3} />;

  return (
    <div className="space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Anonymized Evaluation Data
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Research Exports
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Download learner-concept telemetry including BKT mastery, baseline scores, retest deltas, ASR confidence, and decoupled voice metrics.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a href={apiClient.getResearchExportUrl('csv')} download="prayasnex_research_logs.csv">
            <PrimaryButton size="sm" leftIcon={<FileSpreadsheet className="w-4 h-4" />}>
              Export CSV
            </PrimaryButton>
          </a>
          <a href={apiClient.getResearchExportUrl('json')} target="_blank" rel="noreferrer">
            <SecondaryButton size="sm" leftIcon={<FileJson className="w-4 h-4" />}>
              Open JSON
            </SecondaryButton>
          </a>
        </div>
      </header>

      <DashboardCard
        title="Live Dataset Preview"
        subtitle={`${preview?.count ?? 0} learner-concept evaluation records`}
      >
        {!preview || preview.records.length === 0 ? (
          <EmptyState
            bookAccent={false}
            icon={<Download className="w-6 h-6" />}
            title="No research records available yet"
            description="Records will populate automatically as students attempt assessments and voice exercises."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[var(--pn-border)] text-[var(--pn-text-secondary)] uppercase text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Concept</th>
                  <th className="py-2.5 px-3">Attempts</th>
                  <th className="py-2.5 px-3">Baseline</th>
                  <th className="py-2.5 px-3">Latest</th>
                  <th className="py-2.5 px-3">BKT Mastery</th>
                  <th className="py-2.5 px-3">Retest Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pn-border)]">
                {preview.records.slice(0, 20).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[var(--pn-surface-subtle)]/50">
                    <td className="py-2.5 px-3 font-mono text-[11px]">{String(row.student_id)}</td>
                    <td className="py-2.5 px-3">{String(row.concept_id)}</td>
                    <td className="py-2.5 px-3">{String(row.attempts_count)}</td>
                    <td className="py-2.5 px-3">
                      {row.baseline_score !== null && row.baseline_score !== undefined
                        ? `${Math.round(Number(row.baseline_score) * 100)}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      {Math.round(Number(row.latest_score || 0) * 100)}%
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#3B82F6]">
                      {row.bkt_mastery !== null && row.bkt_mastery !== undefined
                        ? `${Math.round(Number(row.bkt_mastery) * 100)}%`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      {Math.round(Number(row.retest_delta || 0) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardCard>
    </div>
  );
};

export const TeacherSettingsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { isDark, setTheme } = useTheme();

  return (
    <div className="space-y-7 max-w-4xl">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Instructor Account
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Settings
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Manage your instructor profile and display theme.
        </p>
      </header>

      <DashboardCard title="Instructor Profile">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]">
            <div className="text-xs text-[var(--pn-text-secondary)]">Name</div>
            <div className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] mt-0.5">{user?.name}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]">
            <div className="text-xs text-[var(--pn-text-secondary)]">Email</div>
            <div className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] mt-0.5 truncate">{user?.email}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]">
            <div className="text-xs text-[var(--pn-text-secondary)]">Role</div>
            <div className="font-semibold capitalize text-[var(--pn-navy)] dark:text-[#F1F5F9] mt-0.5">{user?.role}</div>
          </div>
        </div>
      </DashboardCard>

      <DashboardCard title="Theme & Session">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SecondaryButton
              size="sm"
              onClick={() => setTheme('light')}
              leftIcon={<Sun className="w-4 h-4 text-[#E5A13B]" />}
              className={!isDark ? 'ring-2 ring-[#3B82F6]' : ''}
            >
              Light Academic
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              onClick={() => setTheme('dark')}
              leftIcon={<Moon className="w-4 h-4 text-[#7CAEFF]" />}
              className={isDark ? 'ring-2 ring-[#7CAEFF]' : ''}
            >
              Dark Mode
            </SecondaryButton>
          </div>
          <SecondaryButton size="sm" onClick={logout} className="text-[#E45D5D]">
            Sign Out
          </SecondaryButton>
        </div>
      </DashboardCard>
    </div>
  );
};
