import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Mic, Square, Send } from 'lucide-react';
import { PrimaryButton } from './Buttons';

interface AudioRecorderProps {
  voiceConsentGiven?: boolean;
  preferTypingFallback?: boolean;
  submitting?: boolean;
  onSubmitAudio: (blob: Blob) => Promise<void> | void;
  onSubmitText: (text: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

const formatTimer = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

export const AudioRecorder: React.FC<AudioRecorderProps> = ({
  voiceConsentGiven = true,
  preferTypingFallback = false,
  submitting = false,
  onSubmitAudio,
  onSubmitText,
  onError,
}) => {
  const [inputMode, setInputMode] = useState<'voice' | 'text'>(
    preferTypingFallback || !voiceConsentGiven ? 'text' : 'voice'
  );
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(24).fill(0.14));
  const [typedText, setTypedText] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, []);

  const cleanupAudio = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startRecording = async () => {
    if (!voiceConsentGiven) {
      onError?.('Voice recording consent is disabled in your Profile & Settings. You can type your explanation below.');
      setInputMode('text');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tickWave = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars: number[] = [];
        for (let i = 0; i < 24; i++) {
          const val = dataArray[i % dataArray.length] / 255;
          bars.push(Math.max(0.14, Math.min(1, val * 1.15)));
        }
        setLevels(bars);
        rafRef.current = requestAnimationFrame(tickWave);
      };
      rafRef.current = requestAnimationFrame(tickWave);

      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        cleanupAudio();
        setLevels(Array(24).fill(0.14));
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (blob.size > 0) {
          await onSubmitAudio(blob);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setElapsedSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanupAudio();
      onError?.('Microphone permission unavailable. You can switch to Typed Explanation below.');
      setInputMode('text');
    }
  };

  const stopAndSubmit = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedText.trim()) return;
    await onSubmitText(typedText.trim());
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] text-xs">
        <button
          type="button"
          onClick={() => setInputMode('voice')}
          disabled={isRecording}
          className={`px-3.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 ${
            inputMode === 'voice'
              ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[var(--pn-text)] shadow-[var(--pn-shadow-sm)]'
              : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]'
          }`}
        >
          <Mic className="w-3.5 h-3.5" /> Voice Recording
        </button>
        <button
          type="button"
          onClick={() => setInputMode('text')}
          disabled={isRecording}
          className={`px-3.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 ${
            inputMode === 'text'
              ? 'bg-[var(--pn-surface)] text-[var(--pn-navy)] dark:text-[var(--pn-text)] shadow-[var(--pn-shadow-sm)]'
              : 'text-[var(--pn-text-secondary)] hover:text-[var(--pn-text)]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" /> Typed Explanation
        </button>
      </div>

      {inputMode === 'voice' ? (
        <div className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-cream)] dark:bg-[var(--pn-surface-subtle)] p-5 space-y-5">
          {/* Waveform + Timer */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isRecording ? 'bg-[#E45D5D] animate-pulse' : 'bg-[#94A3B8]'
                }`}
              />
              <span className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
                {submitting
                  ? 'Transcribing & evaluating...'
                  : isRecording
                  ? 'Recording your explanation'
                  : 'Ready to record'}
              </span>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
              {formatTimer(elapsedSec)}
            </span>
          </div>

          <div
            className="h-16 px-3 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] flex items-center justify-between gap-1"
            aria-label="Audio waveform visualizer"
          >
            {levels.map((lvl, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-full transition-all duration-100 ${
                  isRecording
                    ? 'bg-[#3B82F6] dark:bg-[#7CAEFF]'
                    : 'bg-[var(--pn-border)]'
                }`}
                style={{ height: `${Math.round(lvl * 100)}%` }}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isRecording ? (
              <PrimaryButton
                onClick={startRecording}
                disabled={submitting}
                loading={submitting}
                leftIcon={<Mic className="w-4 h-4" />}
              >
                {submitting ? 'Evaluating...' : 'Start Recording'}
              </PrimaryButton>
            ) : (
              <button
                type="button"
                onClick={stopAndSubmit}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#E45D5D] hover:bg-[#DC2626] text-white shadow-sm"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop &amp; Submit
              </button>
            )}
            <span className="text-xs text-[var(--pn-text-secondary)]">
              {voiceConsentGiven
                ? 'Processed locally via Whisper ASR. Low-confidence audio is never penalized.'
                : 'Voice consent is off — switch to Typed Explanation.'}
            </span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleTextSubmit} className="space-y-3">
          <textarea
            rows={4}
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder="Explain the concept clearly in your own words, covering how it works and why it matters..."
            className="w-full px-4 py-3 rounded-2xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)] placeholder:text-[var(--pn-text-secondary)] focus:outline-none focus:border-[#3B82F6]"
          />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-[var(--pn-text-secondary)]">
              Academic understanding and communication clarity are scored separately.
            </span>
            <PrimaryButton
              type="submit"
              disabled={!typedText.trim() || submitting}
              loading={submitting}
              leftIcon={submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            >
              Submit Explanation
            </PrimaryButton>
          </div>
        </form>
      )}
    </div>
  );
};
