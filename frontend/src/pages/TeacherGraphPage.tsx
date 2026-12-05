import React, { useEffect, useState } from 'react';
import { RefreshCw, CheckCircle2, Download } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { KnowledgeGraphData, MistakeItem, RetestItem } from '../types';

interface TeacherGraphPageProps {
  onStartTest: (conceptId: string) => void;
}

export const TeacherGraphPage: React.FC<TeacherGraphPageProps> = ({ onStartTest }) => {
  const { user } = useAuth();
  const STUDENT_ID = user?.id || 'demo-student-1';

  const [graph, setGraph] = useState<KnowledgeGraphData | null>(null);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [retests, setRetests] = useState<RetestItem[]>([]);
  const [teacherOverview, setTeacherOverview] = useState<any>(null);
  const [bottlenecks, setBottlenecks] = useState<any[]>([]);
  const [broadcastMsg, setBroadcastMsg] = useState<string>('');
  const [broadcastStatus, setBroadcastStatus] = useState<string | null>(null);
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [inspectedStudent, setInspectedStudent] = useState<any>(null);
  const [suggestConceptId, setSuggestConceptId] = useState<string>('ml.optimization.learning_rate');
  const [suggestMessage, setSuggestMessage] = useState<string>('');
  const [suggestPriority, setSuggestPriority] = useState<'normal' | 'high'>('high');
  const [overrideScores, setOverrideScores] = useState<Record<string, string>>({});
  const [edgeWeights, setEdgeWeights] = useState<Record<string, string>>({});
  const [edgeNotice, setEdgeNotice] = useState<string | null>(null);

  useEffect(() => {
    loadAll();
  }, [STUDENT_ID]);

  const loadAll = async () => {
    const [g, m, r, to, stus, bns] = await Promise.all([
      apiClient.getKnowledgeGraph(STUDENT_ID),
      apiClient.getMistakes(STUDENT_ID),
      apiClient.getRetestHistory(STUDENT_ID),
      apiClient.getTeacherOverview(),
      apiClient.getTeacherStudents().catch(() => []),
      apiClient.getClassBottlenecks().catch(() => []),
    ]);
    setGraph(g);
    setMistakes(m);
    setRetests(r);
    setTeacherOverview(to);
    setStudentsList(stus);
    setBottlenecks(bns);
    if (stus.length > 0 && !inspectedStudent) {
      const detail = await apiClient.inspectStudent(stus[0].id).catch(() => null);
      setInspectedStudent(detail);
    }
  };

  const handleOverrideVoice = async (voiceId: string) => {
    const val = parseFloat(overrideScores[voiceId] ?? '0.8');
    if (Number.isNaN(val)) return;
    await apiClient.overrideVoiceScore(voiceId, {
      academic_score: Math.max(0, Math.min(1, val)),
      teacher_notes: 'Reviewed by instructor',
    });
    await loadAll();
  };

  const handleValidateEdge = async (edgeId: string, currentValidated: boolean, currentWeight: number) => {
    const parsed = parseFloat(edgeWeights[edgeId] ?? String(currentWeight));
    const finalWeight = Number.isNaN(parsed) ? currentWeight : Math.max(0, Math.min(1, parsed));
    await apiClient.validatePrerequisiteEdge(edgeId, {
      weight: finalWeight,
      is_expert_validated: !currentValidated,
      validated_by: user?.name || 'Instructor Review',
    });
    setEdgeNotice(`Updated ${edgeId.split('->').pop()} (weight ${finalWeight.toFixed(2)}, ${!currentValidated ? 'Verified' : 'Unverified'}).`);
    await loadAll();
  };

  return (
    <div className="space-y-7">
      <header className="border-b border-[#27272A] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Teacher Portal
          </p>
          <h1 className="text-2xl font-semibold text-[#FAFAFA] mt-1">
            Student Guidance, Prerequisite Graph & Review
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1 max-w-[65ch]">
            Inspect student progress, send targeted concept recommendations, verify curriculum dependencies, and review low-confidence voice responses.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          <a
            href={apiClient.getResearchExportUrl('csv')}
            download="prayasnex_research_logs.csv"
            className="px-3 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Research CSV
          </a>
          <a
            href={apiClient.getResearchExportUrl('json')}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </a>
          <button
            onClick={loadAll}
            className="px-3 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </header>

      {/* Class-Wide Bottlenecks & Broadcast Guidance */}
      {bottlenecks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#FAFAFA]">Class Bottlenecks</h2>
            {broadcastStatus && <span className="text-xs text-[#4ADE80]">{broadcastStatus}</span>}
          </div>
          <div className="border border-[#27272A] rounded-lg bg-[#141416] overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#27272A] text-[#71717A] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-medium">Concept</th>
                  <th className="py-3 px-4 font-medium">Avg Mastery</th>
                  <th className="py-3 px-4 font-medium">Struggling (&lt;70%)</th>
                  <th className="py-3 px-4 font-medium text-right">Broadcast Guidance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]">
                {bottlenecks.map((b) => (
                  <tr key={b.concept_id} className="hover:bg-[#1A1A1E]">
                    <td className="py-3 px-4 font-medium text-[#FAFAFA]">{b.concept_name}</td>
                    <td className="py-3 px-4 text-[#A1A1AA]">{Math.round(b.average_mastery * 100)}%</td>
                    <td className="py-3 px-4 text-[#A1A1AA]">{b.struggling_count} / {b.students_tracked}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={async () => {
                          const msg = broadcastMsg.trim() || `Class focus: review the ${b.concept_name} clip and complete its practice quiz.`;
                          const res = await apiClient.broadcastSuggestion({
                            teacher_id: user?.role === 'teacher' ? user.id : 'teacher-demo-1',
                            concept_id: b.concept_id,
                            message: msg,
                          });
                          setBroadcastStatus(`Sent to ${res.students_notified} struggling student(s) for ${b.concept_name}.`);
                          setBroadcastMsg('');
                        }}
                        className="text-[#2563EB] hover:underline font-medium"
                      >
                        Notify Struggling Students
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Student Roster & Inspector */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#FAFAFA]">Enrolled Students</h2>
          <span className="text-xs text-[#71717A] tabular-nums">{studentsList.length} students</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 border border-[#27272A] rounded-lg bg-[#141416] divide-y divide-[#27272A] max-h-80 overflow-y-auto">
            {studentsList.map((stu) => (
              <button
                key={stu.id}
                onClick={async () => {
                  const detail = await apiClient.inspectStudent(stu.id);
                  setInspectedStudent(detail);
                }}
                className={`w-full text-left p-3.5 text-xs tabular-nums ${
                  inspectedStudent?.student?.id === stu.id ? 'bg-[#1A1A1E]' : 'hover:bg-[#1A1A1E]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#FAFAFA]">{stu.name}</span>
                  <span className="text-[#A1A1AA]">Level {stu.level} · {stu.xp} XP</span>
                </div>
                <div className="text-[#71717A] mt-1 flex justify-between">
                  <span>Mastery: {Math.round(stu.overall_mastery * 100)}%</span>
                  <span>{stu.weak_concept_count} weak · {stu.unresolved_mistakes} mistakes</span>
                </div>
              </button>
            ))}
          </div>

          {inspectedStudent && (
            <div className="lg:col-span-7 border border-[#27272A] rounded-lg bg-[#141416] p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between border-b border-[#27272A] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#FAFAFA]">{inspectedStudent.student.name}</h3>
                  <p className="text-[#71717A]">{inspectedStudent.student.email}</p>
                </div>
                <button
                  onClick={async () => {
                    const tid = user?.role === 'teacher' ? user.id : 'teacher-demo-1';
                    await apiClient.assignMentor(inspectedStudent.student.id, tid);
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] hover:border-[#3F3F46]"
                >
                  Assign to My Class
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 tabular-nums">
                {inspectedStudent.concepts.map((c: any) => (
                  <div key={c.concept_id} className="p-2.5 rounded bg-[#0D0D0E] border border-[#27272A] flex justify-between">
                    <span className="text-[#FAFAFA] truncate">{c.concept_name}</span>
                    <span className="text-[#A1A1AA]">{Math.round(c.mastery * 100)}%</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!suggestMessage.trim()) return;
                  await apiClient.createTeacherSuggestion({
                    teacher_id: user?.role === 'teacher' ? user.id : 'teacher-demo-1',
                    student_id: inspectedStudent.student.id,
                    concept_id: suggestConceptId,
                    message: suggestMessage,
                    priority: suggestPriority,
                  });
                  setSuggestMessage('');
                  setInspectedStudent(await apiClient.inspectStudent(inspectedStudent.student.id));
                }}
                className="pt-3 border-t border-[#27272A] space-y-2.5"
              >
                <div className="font-medium text-[#FAFAFA]">Send Guidance to {inspectedStudent.student.name}</div>
                <div className="flex gap-2">
                  <select
                    value={suggestConceptId}
                    onChange={(e) => setSuggestConceptId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA]"
                  >
                    {(graph?.nodes || []).map((n) => (
                      <option key={n.id} value={n.id}>{n.name}</option>
                    ))}
                  </select>
                  <select
                    value={suggestPriority}
                    onChange={(e) => setSuggestPriority(e.target.value as 'normal' | 'high')}
                    className="px-2.5 py-1.5 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA]"
                  >
                    <option value="high">High Priority</option>
                    <option value="normal">Normal</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={suggestMessage}
                    onChange={(e) => setSuggestMessage(e.target.value)}
                    placeholder="Suggest which clip or concept to review..."
                    className="flex-1 px-3 py-1.5 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA] placeholder-[#71717A]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
                  >
                    Send
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* Concept Dependency Graph Table */}
      {graph && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#FAFAFA]">Concept Dependency Map</h2>
            <div className="flex items-center gap-3 text-xs">
              {edgeNotice && <span className="text-[#4ADE80]">{edgeNotice}</span>}
              <span className="text-[#71717A] tabular-nums">
                {graph.nodes.length} concepts · {graph.edges.length} dependencies
              </span>
            </div>
          </div>

          <div className="border border-[#27272A] rounded-lg bg-[#141416] overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#27272A] text-[#71717A] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-medium">Prerequisite</th>
                  <th className="py-3 px-4 font-medium">Target Concept</th>
                  <th className="py-3 px-4 font-medium">Weight (0–1)</th>
                  <th className="py-3 px-4 font-medium">Verification</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272A]">
                {graph.edges.map((e) => (
                  <tr key={e.id} className="hover:bg-[#1A1A1E]">
                    <td className="py-3 px-4 text-[#FAFAFA]">{e.source.split('.').pop()}</td>
                    <td className="py-3 px-4 text-[#FAFAFA]">{e.target.split('.').pop()}</td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="1"
                        value={edgeWeights[e.id] ?? String(e.weight)}
                        onChange={(ev) => setEdgeWeights((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                        className="w-20 px-2 py-1 rounded bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA]"
                      />
                    </td>
                    <td className="py-3 px-4 text-[#A1A1AA]">
                      {e.is_expert_validated ? `Verified (${e.validated_by || 'Expert'})` : 'Pending Review'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleValidateEdge(e.id, e.is_expert_validated, e.weight)}
                        className="px-2.5 py-1 rounded bg-[#0D0D0E] border border-[#27272A] hover:border-[#3F3F46] text-[#2563EB] font-medium"
                      >
                        {e.is_expert_validated ? 'Unverify / Save' : 'Verify & Save'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Voice Review & Mistake Summary */}
      {teacherOverview && teacherOverview.recent_voice_responses.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-[#FAFAFA]">Voice Response Review</h2>
          <div className="border border-[#27272A] rounded-lg bg-[#141416] divide-y divide-[#27272A]">
            {teacherOverview.recent_voice_responses.map((v: any) => (
              <div key={v.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs tabular-nums">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#FAFAFA]">{v.concept_name}</span>
                    <span className="text-[#71717A]">Speech confidence: {Math.round(v.asr_confidence * 100)}%</span>
                    {v.teacher_override_academic !== null && (
                      <span className="text-[#A1A1AA] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Overridden
                      </span>
                    )}
                  </div>
                  <p className="text-[#A1A1AA]">"{v.transcript || '(empty)'}"</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1"
                    value={overrideScores[v.id] ?? String(v.academic_score)}
                    onChange={(e) => setOverrideScores((prev) => ({ ...prev, [v.id]: e.target.value }))}
                    className="w-20 px-2 py-1 rounded bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA]"
                  />
                  <button
                    onClick={() => handleOverrideVoice(v.id)}
                    className="px-3 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
                  >
                    Save Score
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Mistakes & Retest Gains */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="border border-[#27272A] rounded-lg bg-[#141416] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#FAFAFA]">Active Mistake Bank</h3>
          {mistakes.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">No unresolved mistakes.</p>
          ) : (
            <div className="space-y-2">
              {mistakes.slice(0, 5).map((m) => (
                <div key={m.id} className="p-3 rounded bg-[#0D0D0E] border border-[#27272A] text-xs space-y-1">
                  <div className="flex justify-between font-medium text-[#FAFAFA]">
                    <span>{m.concept_name}</span>
                    <span className="tabular-nums text-[#71717A]">x{m.recurrence_count}</span>
                  </div>
                  <p className="text-[#A1A1AA]">{m.diagnostic_feedback}</p>
                  <button
                    onClick={() => onStartTest(m.concept_id)}
                    className="text-[#2563EB] hover:underline font-medium"
                  >
                    Retest Concept
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border border-[#27272A] rounded-lg bg-[#141416] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#FAFAFA]">Retest Improvement History</h3>
          {retests.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">Retake a concept assessment to track score gains.</p>
          ) : (
            <div className="space-y-2 tabular-nums">
              {retests.slice(0, 5).map((r) => (
                <div key={r.id} className="p-3 rounded bg-[#0D0D0E] border border-[#27272A] flex justify-between text-xs">
                  <span className="text-[#FAFAFA]">{r.concept_name}</span>
                  <span className="text-[#A1A1AA]">
                    {Math.round(r.baseline_score * 100)}% → {Math.round(r.new_score * 100)}% ({r.delta_score >= 0 ? '+' : ''}{Math.round(r.delta_score * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
