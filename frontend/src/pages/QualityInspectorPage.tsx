import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileJson,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { QuestionDetail, AIValidationResult } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';

export const QualityInspectorPage: React.FC = () => {
  const [selectedConcept, setSelectedConcept] = useState('ml.optimization.gradient_descent');
  const [difficulty, setDifficulty] = useState('medium');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedQuestion, setGeneratedQuestion] = useState<QuestionDetail | null>(null);

  const [customJson, setCustomJson] = useState(`{
  "question": "What happens if learning rate is too large in gradient descent?",
  "options": [
    {"id": "A", "text": "The loss oscillates violently and diverges away from minimum"},
    {"id": "B", "text": "All of the above"},
    {"id": "C", "text": "Both A and B"},
    {"id": "D", "text": "None of these"}
  ],
  "correct_option": "A",
  "explanation": "A large alpha overshoots the minimum.",
  "concept_id": "ml.optimization.learning_rate",
  "difficulty": "medium"
}`);

  const [validationResult, setValidationResult] = useState<AIValidationResult | null>(null);
  const [validating, setValidating] = useState(false);

  const handleGenerate = async () => {
    try {
      setGenerating(true);
      setGenerateError(null);
      const q = await apiClient.generateQuestion({
        concept_id: selectedConcept,
        subject: 'Machine Learning',
        topic: 'Optimization',
        difficulty,
      });
      setGeneratedQuestion(q);
    } catch (err: any) {
      setGenerateError(err?.message || 'Error generating AI question');
    } finally {
      setGenerating(false);
    }
  };

  const handleValidateCustom = async () => {
    try {
      setValidating(true);
      const parsed = JSON.parse(customJson);
      const res = await apiClient.validateQuestion(parsed);
      setValidationResult(res);
    } catch (e: any) {
      setValidationResult({
        is_valid: false,
        errors: [`JSON Syntax Error: ${e.message}`],
      });
    } finally {
      setValidating(false);
    }
  };

  const loadPreset = (presetType: 'valid' | 'length_anomaly' | 'lazy_distractors' | 'duplicate_options') => {
    if (presetType === 'valid') {
      setCustomJson(`{
  "question": "In standard Gradient Descent, what does the learning rate alpha determine?",
  "options": [
    {"id": "A", "text": "The step size taken along the negative gradient direction"},
    {"id": "B", "text": "The total number of parameters in the deep network"},
    {"id": "C", "text": "The curvature of the level curves at the origin"},
    {"id": "D", "text": "The batch size utilized for parallel GPU matrix calculation"}
  ],
  "correct_option": "A",
  "explanation": "Alpha scales the gradient vector to control how far weights jump per iteration.",
  "concept_id": "ml.optimization.learning_rate",
  "difficulty": "medium"
}`);
    } else if (presetType === 'length_anomaly') {
      setCustomJson(`{
  "question": "What is the role of learning rate?",
  "options": [
    {"id": "A", "text": "A crucial scaling factor and step size hyperparameter that dictates exactly how far model parameter weights jump along the negative gradient vector at every step to prevent diverging or overshooting the optimal global loss minimum"},
    {"id": "B", "text": "A loss metric"},
    {"id": "C", "text": "An activation function"},
    {"id": "D", "text": "A dataset split"}
  ],
  "correct_option": "A",
  "explanation": "Learning rate is the step size.",
  "concept_id": "ml.optimization.learning_rate",
  "difficulty": "easy"
}`);
    } else if (presetType === 'lazy_distractors') {
      setCustomJson(`{
  "question": "Why do we minimize the loss function?",
  "options": [
    {"id": "A", "text": "To improve model prediction accuracy on target tasks"},
    {"id": "B", "text": "To format memory buffers into arrays"},
    {"id": "C", "text": "All of the above"},
    {"id": "D", "text": "None of these"}
  ],
  "correct_option": "A",
  "explanation": "Minimizing loss reduces prediction errors.",
  "concept_id": "ml.optimization.gradient_descent",
  "difficulty": "medium"
}`);
    } else {
      setCustomJson(`{
  "question": "What is the gradient vector update direction?",
  "options": [
    {"id": "A", "text": "Negative gradient direction"},
    {"id": "B", "text": "Negative gradient direction"},
    {"id": "C", "text": "Positive gradient direction"},
    {"id": "D", "text": "Zero vector direction"}
  ],
  "correct_option": "A",
  "explanation": "Descent requires stepping in the negative gradient direction.",
  "concept_id": "ml.optimization.gradient",
  "difficulty": "easy"
}`);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <DashboardCard
        title="ExamBuddy Rule Verification"
        subtitle="Check MCQ payloads for option-length bias, lazy distractors, and duplicates"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <SecondaryButton size="sm" onClick={() => loadPreset('valid')}>
              Valid Question
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => loadPreset('length_anomaly')}>
              Length Anomaly
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => loadPreset('lazy_distractors')}>
              Lazy Distractors
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => loadPreset('duplicate_options')}>
              Duplicate Options
            </SecondaryButton>
          </div>

          <div>
            <label htmlFor="custom-json-editor" className="text-xs font-semibold text-[var(--pn-text-secondary)] mb-1 flex items-center gap-1.5">
              <FileJson className="w-3.5 h-3.5 text-[#3B82F6]" /> Question Payload (JSON)
            </label>
            <textarea
              id="custom-json-editor"
              rows={8}
              value={customJson}
              onChange={(e) => setCustomJson(e.target.value)}
              className="w-full bg-[var(--pn-bg)] border border-[var(--pn-border)] rounded-xl p-3 font-mono text-xs text-[var(--pn-text)] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <PrimaryButton
            size="sm"
            className="w-full"
            loading={validating}
            onClick={handleValidateCustom}
            leftIcon={<Play className="w-3.5 h-3.5" />}
          >
            Run Validation Heuristics
          </PrimaryButton>

          {validationResult && (
            <div
              className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                validationResult.is_valid
                  ? 'bg-[var(--pn-mint)] border-[#16A36A]/35 text-[#12784E] dark:text-[#4ADE80]'
                  : 'bg-[#FFF0E6] dark:bg-[#38261E] border-[#E45D5D]/35 text-[#B91C1C] dark:text-[#FCA5A5]'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {validationResult.is_valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Passed: Clean Pedagogical Structure
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" /> Rejected ({validationResult.errors.length} violation(s))
                  </>
                )}
              </div>
              {!validationResult.is_valid && (
                <ul className="list-disc list-inside space-y-1 pl-1">
                  {validationResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </DashboardCard>

      <DashboardCard
        title="AI Question Generation & Validator"
        subtitle="Generate a validated MCQ using the Groq AI pipeline"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="inspector-concept-select" className="block text-xs font-semibold text-[var(--pn-text-secondary)] mb-1">
              Target Concept
            </label>
            <select
              id="inspector-concept-select"
              value={selectedConcept}
              onChange={(e) => setSelectedConcept(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-xs text-[var(--pn-text)]"
            >
              <option value="ml.optimization.gradient">Gradient &amp; Directional Derivatives</option>
              <option value="ml.optimization.learning_rate">Learning Rate &amp; Step Size</option>
              <option value="ml.optimization.gradient_descent">Gradient Descent Algorithm</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--pn-text-secondary)] mb-1">
              Difficulty
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['easy', 'medium', 'hard'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize border ${
                    difficulty === d
                      ? 'bg-[var(--pn-sky)] border-[#3B82F6] text-[#1D4ED8] dark:text-[#7CAEFF]'
                      : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <PrimaryButton
            size="sm"
            className="w-full"
            loading={generating}
            onClick={handleGenerate}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            Generate Validated MCQ
          </PrimaryButton>

          {generateError && (
            <div className="p-3 rounded-xl bg-[#FFF0E6] dark:bg-[#38261E] border border-[#E45D5D]/35 text-xs text-[#B91C1C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{generateError}</span>
            </div>
          )}

          {generatedQuestion && (
            <div className="p-4 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">Generated Question</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--pn-sky)] text-[#3B82F6] uppercase font-semibold text-[10px]">
                  {generatedQuestion.difficulty}
                </span>
              </div>
              <div className="font-semibold text-[var(--pn-text)]">{generatedQuestion.question_text}</div>
              <div className="space-y-1.5">
                {generatedQuestion.options.map((o) => (
                  <div
                    key={o.id}
                    className={`p-2 rounded-xl border ${
                      o.id === generatedQuestion.correct_option
                        ? 'bg-[var(--pn-mint)] border-[#16A36A]/35 font-semibold text-[#12784E] dark:text-[#4ADE80]'
                        : 'bg-[var(--pn-surface)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                    }`}
                  >
                    {o.id}. {o.text}
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-[var(--pn-text-secondary)] pt-1 border-t border-[var(--pn-border)]">
                <strong>Explanation: </strong>
                {generatedQuestion.explanation}
              </div>
            </div>
          )}
        </div>
      </DashboardCard>
    </div>
  );
};
