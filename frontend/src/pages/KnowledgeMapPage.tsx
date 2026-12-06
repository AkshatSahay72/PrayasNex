import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Compass, GitBranch, RefreshCw } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type {
  KnowledgeGraphData,
  KnowledgeGraphNode,
  RecommendationItem,
  SubjectDetail,
} from '../types';
import { KnowledgeGraph } from '../components/ui/KnowledgeGraph';
import { DashboardCard } from '../components/ui/Cards';
import { MasteryBadge } from '../components/ui/MasteryBadge';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';
import { AskDoubtModal } from '../components/AskDoubtModal';

interface KnowledgeMapPageProps {
  onSelectConcept: (conceptId: string) => void;
  onStartTest: (conceptId: string) => void;
}

export const KnowledgeMapPage: React.FC<KnowledgeMapPageProps> = ({
  onSelectConcept,
  onStartTest,
}) => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraphNode | null>(null);
  const [conceptRec, setConceptRec] = useState<RecommendationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDoubtModal, setShowDoubtModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadGraph = async (subjId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const [subjs, graphData] = await Promise.all([
        apiClient.getSubjects(studentId).catch(() => []),
        apiClient.getKnowledgeGraph(studentId, subjId || undefined),
      ]);
      setSubjects(subjs);
      setGraph(graphData);
      if (graphData.nodes.length > 0) {
        const match = selectedNode
          ? graphData.nodes.find((n) => n.id === selectedNode.id)
          : null;
        setSelectedNode(match || graphData.nodes[0]);
      } else {
        setSelectedNode(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load knowledge map.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGraph(selectedSubjectId);
  }, [studentId, selectedSubjectId]);

  useEffect(() => {
    if (!selectedNode) {
      setConceptRec(null);
      return;
    }
    let active = true;
    apiClient
      .getConceptRecommendation(studentId, selectedNode.id)
      .then((rec) => {
        if (active) setConceptRec(rec);
      })
      .catch(() => {
        if (active) setConceptRec(null);
      });
    return () => {
      active = false;
    };
  }, [studentId, selectedNode?.id]);

  const nodeRelations = useMemo(() => {
    if (!graph || !selectedNode) return { prerequisites: [], dependents: [] };
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const prerequisites = graph.edges
      .filter((e) => e.target === selectedNode.id)
      .map((e) => ({ edge: e, node: nodeMap.get(e.source) }))
      .filter((x) => Boolean(x.node));
    const dependents = graph.edges
      .filter((e) => e.source === selectedNode.id)
      .map((e) => ({ edge: e, node: nodeMap.get(e.target) }))
      .filter((x) => Boolean(x.node));
    return { prerequisites, dependents };
  }, [graph, selectedNode]);

  if (loading && !graph) {
    return <LoadingSkeleton cards={0} rows={4} />;
  }

  if (error || !graph) {
    return (
      <EmptyState
        title="Unable to load Knowledge Map"
        description={error || 'Could not retrieve the prerequisite concept graph.'}
        action={<PrimaryButton onClick={() => loadGraph(selectedSubjectId)}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Prerequisite Knowledge Graph
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Knowledge Map
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Explore how concepts depend on each other, inspect real-time Bayesian mastery, and jump directly to foundational gaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subjects.length > 0 && (
            <select
              aria-label="Filter by subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-xs font-medium text-[var(--pn-text)]"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <SecondaryButton
            size="sm"
            onClick={() => loadGraph(selectedSubjectId)}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </SecondaryButton>
        </div>
      </header>

      {graph.nodes.length === 0 ? (
        <EmptyState
          title="No concepts in this view"
          description="Select a different subject filter or add concepts under My Learning."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Graph Canvas */}
          <div className="lg:col-span-8">
            <KnowledgeGraph
              data={graph}
              selectedNodeId={selectedNode?.id}
              onSelectNode={(n) => setSelectedNode(n)}
              heightClass="h-[520px]"
            />
          </div>

          {/* Concept Details Inspector */}
          <div className="lg:col-span-4 space-y-4">
            {selectedNode ? (
              <DashboardCard
                title={selectedNode.name}
                subtitle={`Concept ID: ${selectedNode.id}`}
                action={<MasteryBadge status={selectedNode.status} mastery={selectedNode.mastery} />}
              >
                <div className="space-y-5">
                  <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--pn-text-secondary)] font-medium">BKT Mastery Probability</span>
                    <span className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {Math.round(selectedNode.mastery > 1 ? selectedNode.mastery : selectedNode.mastery * 100)}%
                    </span>
                  </div>

                  {/* Prerequisites */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)] flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5" /> Prerequisites
                    </div>
                    {nodeRelations.prerequisites.length === 0 ? (
                      <p className="text-xs text-[var(--pn-text-secondary)]">
                        Foundational concept — no prerequisites required.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {nodeRelations.prerequisites.map(({ edge, node }) => (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => node && setSelectedNode(node)}
                            className="w-full text-left p-2.5 rounded-xl bg-[var(--pn-surface-subtle)] hover:bg-[var(--pn-sky)]/60 border border-[var(--pn-border)] flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-medium text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                              {node?.name}
                            </span>
                            <MasteryBadge status={node?.status || 'not_started'} mastery={node?.mastery} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Dependent Concepts */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--pn-text-secondary)] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Unlocks / Dependent Concepts
                    </div>
                    {nodeRelations.dependents.length === 0 ? (
                      <p className="text-xs text-[var(--pn-text-secondary)]">
                        Terminal concept in this topic path.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {nodeRelations.dependents.map(({ edge, node }) => (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => node && setSelectedNode(node)}
                            className="w-full text-left p-2.5 rounded-xl bg-[var(--pn-surface-subtle)] hover:bg-[var(--pn-sky)]/60 border border-[var(--pn-border)] flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-medium text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                              {node?.name}
                            </span>
                            <MasteryBadge status={node?.status || 'not_started'} mastery={node?.mastery} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Suggested Next Step */}
                  {conceptRec && (
                    <div className="p-3.5 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/20 space-y-1.5 text-xs">
                      <div className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[#3B82F6]" />
                        <span>{conceptRec.title}</span>
                      </div>
                      <p className="text-[var(--pn-text-secondary)] leading-relaxed">
                        {conceptRec.recommendation}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <PrimaryButton
                      size="sm"
                      className="flex-1"
                      onClick={() => onStartTest(selectedNode.id)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Practice Quiz
                    </PrimaryButton>
                    <SecondaryButton
                      size="sm"
                      className="flex-1"
                      onClick={() => onSelectConcept(selectedNode.id)}
                      leftIcon={<BookOpen className="w-3.5 h-3.5" />}
                    >
                      Study Guide
                    </SecondaryButton>
                    <SecondaryButton
                      size="sm"
                      onClick={() => setShowDoubtModal(true)}
                    >
                      Ask a Doubt
                    </SecondaryButton>
                  </div>
                </div>
              </DashboardCard>
            ) : (
              <EmptyState
                title="Select a concept node"
                description="Click any node on the Knowledge Map to inspect prerequisites, mastery probability, and next actions."
              />
            )}
          </div>
        </div>
      )}

      {selectedNode && (
        <AskDoubtModal
          open={showDoubtModal}
          conceptId={selectedNode.id}
          conceptName={selectedNode.name}
          onClose={() => setShowDoubtModal(false)}
        />
      )}
    </div>
  );
};
