import React, { useEffect, useState } from 'react';
import { BookOpen, CheckSquare, FileText, Sparkles, Loader2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import type { SubjectDetail, NoteResponse, DynamicNotesBundle, SecureQuestion, AssessmentSubmissionResult } from '../types';

interface NotesPageProps {
  onStartTest: (conceptId: string) => void;
  onOpenLecture: () => void;
}

export const NotesPage: React.FC<NotesPageProps> = ({ onStartTest, onOpenLecture }) => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [bundle, setBundle] = useState<DynamicNotesBundle | null>(null);
  const [mode, setMode] = useState<'concept' | 'weak' | 'strong' | 'combined'>('concept');
  const [selectedConceptId, setSelectedConceptId] = useState<string>('ml.optimization.gradient_descent');
  const [conceptNote, setConceptNote] = useState<NoteResponse | null>(null);
  const [microQuestion, setMicroQuestion] = useState<SecureQuestion | null>(null);
  const [microSelected, setMicroSelected] = useState<string>('');
  const [microResult, setMicroResult] = useState<AssessmentSubmissionResult | null>(null);
  const [checkingMicro, setCheckingMicro] = useState(false);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const [subjs, dynBundle] = await Promise.all([
          apiClient.getSubjects(studentId),
          apiClient.getDynamicNotesBundle(studentId),
        ]);
        setSubjects(subjs);
        setBundle(dynBundle);
        const firstConcept = subjs[0]?.topics[0]?.concepts[0]?.id;
        const targetId = firstConcept || 'ml.optimization.gradient_descent';
        setSelectedConceptId(targetId);
        const [note, qs] = await Promise.all([
          apiClient.getNote(targetId, studentId, false),
          apiClient.getAssessmentQuestions(targetId, 1).catch(() => []),
        ]);
        setConceptNote(note);
        setMicroQuestion(qs[0] || null);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [studentId]);

  const handleSelectConcept = async (cid: string) => {
    setMode('concept');
    setSelectedConceptId(cid);
    setMicroSelected('');
    setMicroResult(null);
    setLoading(true);
    try {
      const [note, qs] = await Promise.all([
        apiClient.getNote(cid, studentId, false),
        apiClient.getAssessmentQuestions(cid, 1).catch(() => []),
      ]);
      setConceptNote(note);
      setMicroQuestion(qs[0] || null);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckMicro = async () => {
    if (!microQuestion || !microSelected) return;
    setCheckingMicro(true);
    try {
      const res = await apiClient.submitAssessment({
        student_id: studentId,
        concept_id: selectedConceptId,
        answers: [{ question_id: microQuestion.id, selected_option: microSelected }],
      });
      setMicroResult(res);
    } finally {
      setCheckingMicro(false);
    }
  };

  const handleCustomizeNote = async (focus: string) => {
    setRegenerating(true);
    try {
      const updated = await apiClient.generateNoteWithAI({
        concept_id: selectedConceptId,
        student_id: studentId,
        focus_areas: [focus],
      });
      setConceptNote(updated);
    } finally {
      setRegenerating(false);
    }
  };

  const allConcepts = subjects.flatMap((s) =>
    s.topics.flatMap((t) =>
      t.concepts.map((c) => ({ ...c, topicName: t.name }))
    )
  );

  const activeMarkdown =
    mode === 'concept'
      ? conceptNote?.markdown_content || ''
      : mode === 'weak'
      ? bundle?.weak_notes.markdown_content || ''
      : mode === 'strong'
      ? bundle?.strong_notes.markdown_content || ''
      : bundle?.combined_notes.markdown_content || '';

  return (
    <div className="space-y-6">
      <header className="border-b border-[#27272A] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Study Notes
          </p>
          <h1 className="text-2xl font-semibold text-[#FAFAFA] mt-1">
            Concept Guides & Personalized Summaries
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1 max-w-[65ch]">
            Read full-width, structured explanations with rendered mathematical notation, or switch to your weak, strong, and combined review sheets.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={onOpenLecture}
            className="px-3 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs font-medium text-[#FAFAFA] hover:border-[#3F3F46]"
          >
            Watch Related Clip
          </button>
          {mode === 'concept' && (
            <button
              onClick={() => onStartTest(selectedConceptId)}
              className="px-3.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white inline-flex items-center gap-1.5"
            >
              <CheckSquare className="w-3.5 h-3.5" /> Practice Concept
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Rail: Summary Views & Concept Index */}
        <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-20">
          <div className="border border-[#27272A] rounded-lg bg-[#141416] p-3 space-y-1">
            <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Personalized Review Sheets
            </div>
            {[
              { id: 'weak', label: 'Weak Areas & Mistakes' },
              { id: 'strong', label: 'Mastered Concepts' },
              { id: 'combined', label: 'Full Course Summary' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setMode(item.id as any)}
                className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium flex items-center gap-2 ${
                  mode === item.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#1A1A1E]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="border border-[#27272A] rounded-lg bg-[#141416] p-3 space-y-1">
            <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              Concept Guides
            </div>
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {allConcepts.map((c) => {
                const isSelected = mode === 'concept' && selectedConceptId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => handleSelectConcept(c.id)}
                    className={`w-full text-left px-3 py-2 rounded-md text-xs flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-[#1A1A1E] text-[#FAFAFA] border border-[#3F3F46]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#1A1A1E] border border-transparent'
                    }`}
                  >
                    <span className="truncate flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#71717A]" />
                      {c.name}
                    </span>
                    <span className="tabular-nums text-[11px] text-[#71717A] shrink-0">
                      {Math.round(c.student_mastery * 100)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Full-Width Reading Canvas */}
        <article className="lg:col-span-8 border border-[#27272A] rounded-lg bg-[#141416] p-6 sm:p-10 min-h-[540px]">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-[#A1A1AA] py-12">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading study guide...
            </div>
          ) : (
            <div className="max-w-[65ch] space-y-6">
              {mode === 'concept' && conceptNote && (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#27272A]">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-[#71717A]">
                      {conceptNote.concept_name}
                    </span>
                    <h2 className="text-xl font-semibold text-[#FAFAFA]">{conceptNote.title}</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCustomizeNote('simple intuition and step-by-step example')}
                      disabled={regenerating}
                      className="px-2.5 py-1.5 rounded-md bg-[#1A1A1E] border border-[#27272A] text-xs text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1.5"
                    >
                      {regenerating ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-[#2563EB]" />
                      )}
                      Simplify with Examples
                    </button>
                  </div>
                </div>
              )}

              <MarkdownRenderer content={activeMarkdown} />

              {mode === 'concept' && microQuestion && (
                <div className="mt-8 pt-6 border-t border-[#27272A] space-y-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                    Try It Yourself · Quick Concept Check
                  </div>
                  <p className="text-sm font-medium text-[#FAFAFA]">{microQuestion.question_text}</p>
                  <div className="space-y-2">
                    {microQuestion.options.map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-3 p-3 rounded-md border text-xs cursor-pointer ${
                          microSelected === opt.id
                            ? 'bg-[#1A1A1E] border-[#2563EB] text-[#FAFAFA]'
                            : 'bg-[#0D0D0E] border-[#27272A] text-[#A1A1AA] hover:border-[#3F3F46]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="micro-check"
                          checked={microSelected === opt.id}
                          onChange={() => setMicroSelected(opt.id)}
                          className="accent-[#2563EB]"
                        />
                        <span>{opt.id}. {opt.text}</span>
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleCheckMicro}
                      disabled={!microSelected || checkingMicro}
                      className="px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium disabled:opacity-50"
                    >
                      {checkingMicro ? 'Checking...' : 'Check Answer'}
                    </button>
                  </div>

                  {microResult && microResult.items[0] && (
                    <div className="p-3.5 rounded-md bg-[#0D0D0E] border border-[#27272A] space-y-2 text-xs">
                      <div className={`font-semibold ${microResult.items[0].is_correct ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'}`}>
                        {microResult.items[0].is_correct ? 'Correct (+25 XP)' : `Incorrect — Correct answer: ${microResult.items[0].correct_option}`}
                      </div>
                      <p className="text-[#A1A1AA]">{microResult.items[0].explanation}</p>
                      {!microResult.items[0].is_correct && (
                        <button
                          onClick={onOpenLecture}
                          className="text-[#2563EB] hover:underline font-medium"
                        >
                          Watch the related lecture clip
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
