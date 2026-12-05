import React, { useEffect, useState, useRef } from 'react';
import {
  Play,
  Search,
  Mic,
  MicOff,
  Clock,
  AlertTriangle,
  Sliders,
  Loader2,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type {
  SubjectDetail,
  LectureDetail,
  RecommendedClip,
  StudentPreferences,
  InterventionDecision,
  VoiceEvaluationResult,
  YouTubeSearchResult,
  LectureSegment
} from '../types';

interface LectureStudioPageProps {
  onStartTest: (conceptId: string) => void;
  onOpenConceptStudy: (conceptId: string) => void;
}

const formatTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const LectureStudioPage: React.FC<LectureStudioPageProps> = ({
  onStartTest,
  onOpenConceptStudy,
}) => {
  const { user } = useAuth();
  const STUDENT_ID = user?.id || 'demo-student-1';

  const [subjects, setSubjects] = useState<SubjectDetail[]>([]);
  const [lectures, setLectures] = useState<LectureDetail[]>([]);
  const [activeLecture, setActiveLecture] = useState<LectureDetail | null>(null);
  const [recommendedClips, setRecommendedClips] = useState<RecommendedClip[]>([]);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [seekStart, setSeekStart] = useState<number>(0);
  const [seekEnd, setSeekEnd] = useState<number | null>(null);
  const [focusedClipMode, setFocusedClipMode] = useState<boolean>(true);
  const [activeClipName, setActiveClipName] = useState<string | null>(null);

  const [ytQuery, setYtQuery] = useState('gradient descent machine learning lecture');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [searchingYt, setSearchingYt] = useState(false);
  const [ingestingUrl, setIngestingUrl] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState('ml.optimization');

  const [prefs, setPrefs] = useState<StudentPreferences | null>(null);
  const [intervention, setIntervention] = useState<InterventionDecision | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);

  const [voiceConceptId, setVoiceConceptId] = useState('ml.optimization.gradient_descent');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [evaluatingVoice, setEvaluatingVoice] = useState(false);
  const [voiceResult, setVoiceResult] = useState<VoiceEvaluationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pre-Lecture 5-Min Diagnostic Gate
  const [showPreDiag, setShowPreDiag] = useState(false);
  const [preDiagPrompts, setPreDiagPrompts] = useState<any[]>([]);
  const [preDiagAnswers, setPreDiagAnswers] = useState<Record<string, string>>({});
  const [preDiagSubmitting, setPreDiagSubmitting] = useState(false);

  // Live YouTube IFrame API Sync + Auto-Pause
  const [clipCompletedNotice, setClipCompletedNotice] = useState(false);
  const ytPlayerRef = useRef<any>(null);
  const playerContainerId = 'prayasnex-yt-player';

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    loadInitialData();
  }, [STUDENT_ID]);

  // YouTube IFrame Player API: live timestamp sync + auto-pause at clip end
  useEffect(() => {
    if (!activeLecture) return;
    let pollTimer: number | undefined;
    let cancelled = false;

    const initPlayer = () => {
      const w = window as any;
      if (!w.YT || !w.YT.Player || cancelled) return;
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
        ytPlayerRef.current.destroy();
      }
      ytPlayerRef.current = new w.YT.Player(playerContainerId, {
        videoId: activeLecture.youtube_video_id,
        playerVars: {
          start: seekStart,
          ...(focusedClipMode && seekEnd !== null ? { end: seekEnd } : {}),
          rel: 0,
        },
        events: {
          onStateChange: (event: any) => {
            if (event.data === 1) {
              setClipCompletedNotice(false);
              pollTimer = window.setInterval(() => {
                if (ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
                  const t = ytPlayerRef.current.getCurrentTime();
                  setCurrentTime(t);
                  if (focusedClipMode && seekEnd !== null && t >= seekEnd) {
                    ytPlayerRef.current.pauseVideo();
                    setClipCompletedNotice(true);
                    if (pollTimer) clearInterval(pollTimer);
                  }
                }
              }, 1000);
            } else if (pollTimer) {
              clearInterval(pollTimer);
            }
          },
        },
      });
    };

    const w = window as any;
    if (w.YT && w.YT.Player) {
      initPlayer();
    } else {
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
      w.onYouTubeIframeAPIReady = () => initPlayer();
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [activeLecture?.youtube_video_id, seekStart, seekEnd, focusedClipMode]);

  const loadInitialData = async () => {
    try {
      const [subjs, lecs, prefData] = await Promise.all([
        apiClient.getSubjects(STUDENT_ID),
        apiClient.getLectures(),
        apiClient.getPreferences(STUDENT_ID),
      ]);
      setSubjects(subjs);
      setLectures(lecs);
      setPrefs(prefData);
      if (lecs.length > 0) selectLecture(lecs[0]);
      if (subjs.length > 0 && subjs[0].topics.length > 0) setSelectedTopicId(subjs[0].topics[0].id);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load lecture data.');
    }
  };

  const selectLecture = async (lec: LectureDetail) => {
    setActiveLecture(lec);
    setCurrentTime(0);
    setSeekStart(0);
    setSeekEnd(null);
    setActiveClipName(null);
    if (lec.segments.length > 0) setVoiceConceptId(lec.segments[0].concept_id);

    try {
      const clips: RecommendedClip[] = await apiClient.getRecommendedClips(lec.id, STUDENT_ID);
      setRecommendedClips(clips);
      if (clips.length > 0) {
        const top = clips[0];
        setSeekStart(Math.floor(top.t_start));
        setSeekEnd(Math.floor(top.t_end));
        setCurrentTime(top.t_start);
        setActiveClipName(top.concept_name);
        setVoiceConceptId(top.concept_id);
      }
    } catch {
      setRecommendedClips([]);
    }
  };

  const jumpToClip = (tStart: number, conceptId?: string, tEnd?: number, conceptName?: string) => {
    setSeekStart(Math.floor(tStart));
    setSeekEnd(tEnd !== undefined ? Math.floor(tEnd) : null);
    setCurrentTime(tStart);
    setActiveClipName(conceptName || null);
    if (conceptId) {
      setVoiceConceptId(conceptId);
      triggerIntervention(conceptId, tStart);
    }
  };

  const triggerIntervention = async (conceptId: string, t: number) => {
    try {
      const res = await apiClient.computeIntervention({
        student_id: STUDENT_ID,
        concept_id: conceptId,
        timestamp: t,
        recent_interruptions: 0,
      });
      setIntervention(res);
    } catch {
      // ignore
    }
  };

  const handleSearchYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ytQuery.trim()) return;
    setSearchingYt(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.searchYouTubeLectures(ytQuery, 4);
      setYtResults(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'YouTube search failed.');
    } finally {
      setSearchingYt(false);
    }
  };

  const handleIngestLecture = async (yt: YouTubeSearchResult) => {
    setIngestingUrl(yt.url);
    setErrorMsg(null);
    try {
      const newLec: LectureDetail = await apiClient.ingestYouTubeLecture({
        topic_id: selectedTopicId,
        youtube_url: yt.url,
        title: yt.title,
        run_whisper: true,
      });
      setLectures((prev) => [newLec, ...prev]);
      await selectLecture(newLec);
      setYtResults([]);
    } catch (err: any) {
      setErrorMsg(err.message || 'Whisper transcription failed.');
    } finally {
      setIngestingUrl(null);
    }
  };

  const togglePreference = async (key: keyof StudentPreferences) => {
    if (!prefs) return;
    const updated = await apiClient.updatePreferences(STUDENT_ID, { [key]: !prefs[key] });
    setPrefs(updated);
  };

  const startRecording = async () => {
    if (!prefs?.voice_consent_given) {
      setErrorMsg('Enable voice consent in Preferences or use the text explanation box.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await submitVoiceBlob(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Microphone unavailable. Use the text explanation box instead.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const submitVoiceBlob = async (blob: Blob) => {
    setEvaluatingVoice(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('student_id', STUDENT_ID);
      fd.append('concept_id', voiceConceptId);
      fd.append('prompt_text', 'Explain this concept in your own words.');
      fd.append('audio', blob, 'student_answer.webm');
      setVoiceResult(await apiClient.evaluateVoiceOrText(fd));
    } catch (err: any) {
      setErrorMsg(err.message || 'Voice evaluation failed.');
    } finally {
      setEvaluatingVoice(false);
    }
  };

  const submitTypedExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedAnswer.trim()) return;
    setEvaluatingVoice(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('student_id', STUDENT_ID);
      fd.append('concept_id', voiceConceptId);
      fd.append('prompt_text', 'Explain this concept in your own words.');
      fd.append('typed_response', typedAnswer);
      setVoiceResult(await apiClient.evaluateVoiceOrText(fd));
    } catch (err: any) {
      setErrorMsg(err.message || 'Evaluation failed.');
    } finally {
      setEvaluatingVoice(false);
    }
  };

  const activeSegments: LectureSegment[] = activeLecture
    ? activeLecture.segments.filter((s) => currentTime >= s.t_start && currentTime < s.t_end)
    : [];

  const allTopics = subjects.flatMap((s) => s.topics);

  return (
    <div className="space-y-6">
      <header className="border-b border-[#27272A] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
            Lecture Clips
          </p>
          <h1 className="text-2xl font-semibold text-[#FAFAFA] mt-1">
            Focused Concept Video Clips
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1 max-w-[65ch]">
            Watch only the exact lecture segments you need. Search YouTube lectures, index timestamps locally with Whisper, and test your understanding.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          {activeLecture && (
            <button
              onClick={async () => {
                const prompts = await apiClient.getPreLectureDiagnostic(activeLecture.id).catch(() => []);
                setPreDiagPrompts(prompts);
                setShowPreDiag((p) => !p);
              }}
              className="px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
            >
              5-Min Pre-Lecture Check
            </button>
          )}
          <button
            onClick={() => setShowPrefs((p) => !p)}
            className="px-3 py-1.5 rounded-md bg-[#141416] border border-[#27272A] text-xs font-medium text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Learning Preferences
          </button>
        </div>
      </header>

      {showPreDiag && preDiagPrompts.length > 0 && (
        <div className="p-5 rounded-lg bg-[#141416] border border-[#27272A] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#FAFAFA]">Pre-Lecture Diagnostic Gate</h3>
              <p className="text-xs text-[#A1A1AA]">
                Answer briefly so we can skip concepts you already know and queue only the clips you need.
              </p>
            </div>
            <button onClick={() => setShowPreDiag(false)} className="text-xs text-[#71717A] hover:text-[#FAFAFA]">
              Close
            </button>
          </div>
          <div className="space-y-3">
            {preDiagPrompts.map((p) => (
              <div key={p.concept_id} className="space-y-1.5 text-xs">
                <label className="font-medium text-[#FAFAFA] block">{p.prompt}</label>
                <input
                  type="text"
                  value={preDiagAnswers[p.concept_id] || ''}
                  onChange={(e) => setPreDiagAnswers((prev) => ({ ...prev, [p.concept_id]: e.target.value }))}
                  placeholder="Type a 1-2 sentence explanation..."
                  className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-[#FAFAFA]"
                />
              </div>
            ))}
          </div>
          <button
            disabled={preDiagSubmitting}
            onClick={async () => {
              setPreDiagSubmitting(true);
              try {
                for (const p of preDiagPrompts) {
                  const ans = (preDiagAnswers[p.concept_id] || '').trim();
                  if (ans) {
                    const fd = new FormData();
                    fd.append('student_id', STUDENT_ID);
                    fd.append('concept_id', p.concept_id);
                    fd.append('prompt_text', p.prompt);
                    fd.append('typed_response', ans);
                    await apiClient.evaluateVoiceOrText(fd);
                  }
                }
                if (activeLecture) {
                  await selectLecture(activeLecture);
                }
                setShowPreDiag(false);
              } finally {
                setPreDiagSubmitting(false);
              }
            }}
            className="px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
          >
            {preDiagSubmitting ? 'Updating Clip Queue...' : 'Update My Clip Queue'}
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-md bg-[#1F1215] border border-[#5B2126] text-[#FCA5A5] text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {showPrefs && prefs && (
        <div className="p-5 rounded-lg bg-[#141416] border border-[#27272A] space-y-3">
          <div className="text-xs font-medium text-[#FAFAFA]">Intervention & Accessibility Settings</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {[
              ['enable_in_lecture_quizzes', 'In-lecture quizzes'],
              ['enable_auto_pause_prereq', 'Pause for weak prerequisites'],
              ['enable_concept_highlighting', 'Highlight active concepts'],
              ['enable_spoken_prompts', 'Spoken reflection prompts'],
              ['enable_supplementary_exercises', 'Extra practice exercises'],
              ['voice_consent_given', 'Voice recording consent'],
              ['prefer_typing_fallback', 'Prefer typing over voice'],
            ].map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between p-2.5 rounded-md bg-[#0D0D0E] border border-[#27272A] cursor-pointer"
              >
                <span className="text-[#A1A1AA]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[key as keyof StudentPreferences])}
                  onChange={() => togglePreference(key as keyof StudentPreferences)}
                  className="accent-[#2563EB] w-3.5 h-3.5"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Search YouTube & Index with Local Whisper */}
      <div className="p-4 rounded-lg bg-[#141416] border border-[#27272A] space-y-3">
        <form onSubmit={handleSearchYouTube} className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            className="px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-xs text-[#FAFAFA]"
          >
            {allTopics.map((t) => (
              <option key={t.id} value={t.id}>Topic: {t.name}</option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-2.5" />
            <input
              type="text"
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              placeholder="Search YouTube lectures to index by concept..."
              className="w-full pl-9 pr-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingYt}
            className="px-4 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {searchingYt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Search
          </button>
        </form>

        {ytResults.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {ytResults.map((yt) => (
              <div key={yt.video_id} className="flex gap-3 p-2.5 rounded-md bg-[#0D0D0E] border border-[#27272A] items-center">
                <img src={yt.thumbnail} alt={yt.title} className="w-24 h-14 object-cover rounded shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-[#FAFAFA] truncate">{yt.title}</div>
                  <div className="text-[11px] text-[#71717A] tabular-nums">
                    {yt.channel} · {formatTime(yt.duration_seconds)}
                  </div>
                  <button
                    onClick={() => handleIngestLecture(yt)}
                    disabled={ingestingUrl !== null}
                    className="mt-1.5 px-2.5 py-1 rounded bg-[#1A1A1E] border border-[#27272A] text-[11px] text-[#FAFAFA] hover:border-[#3F3F46] inline-flex items-center gap-1"
                  >
                    {ingestingUrl === yt.url ? (
                      <><Loader2 className="w-3 h-3 animate-spin" /> Indexing with Whisper...</>
                    ) : (
                      'Index Lecture Clips'
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Split: Clip Player (7 cols) + Concept Context & Spoken Check (5 cols) */}
      {activeLecture && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            {focusedClipMode && seekEnd !== null && (
              <div className="px-4 py-2.5 rounded-md bg-[#141416] border border-[#27272A] flex items-center justify-between gap-3 text-xs tabular-nums">
                <div>
                  <span className="font-medium text-[#FAFAFA]">
                    Focused Clip{activeClipName ? `: ${activeClipName}` : ''}
                  </span>
                  <span className="text-[#A1A1AA] ml-2">
                    ({formatTime(seekStart)} – {formatTime(seekEnd)})
                  </span>
                </div>
                <button
                  onClick={() => setFocusedClipMode(false)}
                  className="text-[#2563EB] hover:underline shrink-0"
                >
                  Show full video
                </button>
              </div>
            )}

            <div className="rounded-lg overflow-hidden border border-[#27272A] bg-black aspect-video">
              <div id={playerContainerId} className="w-full h-full" />
            </div>

            {clipCompletedNotice && (
              <div className="p-3.5 rounded-md bg-[#141416] border border-[#2563EB] flex items-center justify-between gap-3 text-xs">
                <span className="text-[#FAFAFA] font-medium">
                  Clip finished. Test your understanding before moving on.
                </span>
                <button
                  onClick={() => onStartTest(voiceConceptId)}
                  className="px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium shrink-0"
                >
                  Take Quick Quiz
                </button>
              </div>
            )}

            <div className="p-4 rounded-lg bg-[#141416] border border-[#27272A] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#FAFAFA] truncate">{activeLecture.title}</h2>
                <span className="text-[11px] text-[#71717A] tabular-nums shrink-0">
                  {formatTime(currentTime)} / {formatTime(activeLecture.duration_seconds)}
                </span>
              </div>

              {lectures.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {lectures.map((lec) => (
                    <button
                      key={lec.id}
                      onClick={() => selectLecture(lec)}
                      className={`px-2.5 py-1 rounded text-xs border ${
                        lec.id === activeLecture.id
                          ? 'bg-[#1A1A1E] border-[#3F3F46] text-[#FAFAFA]'
                          : 'bg-[#0D0D0E] border-[#27272A] text-[#A1A1AA] hover:text-[#FAFAFA]'
                      }`}
                    >
                      {lec.title.slice(0, 34)}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(100, Math.floor(activeLecture.duration_seconds || 960))}
                  value={currentTime}
                  onChange={(e) => setCurrentTime(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <div className="pt-3 border-t border-[#27272A] space-y-2.5">
                <div className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                  Recommended Clips for Your Gaps
                </div>
                {recommendedClips.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">All concepts in this lecture are mastered.</p>
                ) : (
                  <div className="divide-y divide-[#27272A] border border-[#27272A] rounded-md bg-[#0D0D0E]">
                    {recommendedClips.map((clip) => (
                      <div key={clip.segment_id} className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#FAFAFA] flex items-center gap-2 tabular-nums">
                            <span>{clip.concept_name}</span>
                            <span className="text-[11px] text-[#71717A]">
                              {formatTime(clip.t_start)} – {formatTime(clip.t_end)}
                            </span>
                          </div>
                          <p className="text-xs text-[#A1A1AA] mt-0.5">{clip.reason}</p>
                        </div>
                        <button
                          onClick={() => {
                            setFocusedClipMode(true);
                            jumpToClip(clip.t_start, clip.concept_id, clip.t_end, clip.concept_name);
                          }}
                          className="px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
                        >
                          <Play className="w-3 h-3" /> Play Clip
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Concept Breakdown + Spoken/Typed Check */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-5 rounded-lg bg-[#141416] border border-[#27272A] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium uppercase tracking-wider text-[#71717A] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Concepts at {formatTime(currentTime)}
                </h3>
                <span className="text-xs text-[#71717A] tabular-nums">{activeLecture.segments.length} total</span>
              </div>

              <div className="space-y-3">
                {(activeSegments.length > 0 ? activeSegments : activeLecture.segments).map((seg) => (
                  <div
                    key={seg.id}
                    className={`p-3.5 rounded-md border space-y-2 ${
                      activeSegments.some((a) => a.id === seg.id)
                        ? 'bg-[#1A1A1E] border-[#3F3F46]'
                        : 'bg-[#0D0D0E] border-[#27272A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#FAFAFA]">{seg.concept_name}</span>
                      <button
                        onClick={() => {
                          setFocusedClipMode(true);
                          jumpToClip(seg.t_start, seg.concept_id, seg.t_end, seg.concept_name);
                        }}
                        className="text-[11px] text-[#2563EB] hover:underline tabular-nums"
                      >
                        {formatTime(seg.t_start)} – {formatTime(seg.t_end)}
                      </button>
                    </div>
                    <p className="text-xs text-[#A1A1AA]">{seg.summary}</p>
                    <div className="flex flex-wrap gap-2 pt-1 text-xs">
                      <button
                        onClick={() => onOpenConceptStudy(seg.concept_id)}
                        className="px-2.5 py-1 rounded bg-[#141416] border border-[#27272A] text-[#FAFAFA] hover:border-[#3F3F46]"
                      >
                        Read Notes
                      </button>
                      <button
                        onClick={() => onStartTest(seg.concept_id)}
                        className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                      >
                        Practice Quiz
                      </button>
                      <button
                        onClick={() => triggerIntervention(seg.concept_id, seg.t_start)}
                        className="px-2.5 py-1 rounded bg-[#141416] border border-[#27272A] text-[#A1A1AA] hover:text-[#FAFAFA]"
                      >
                        Check Readiness
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {intervention && (
              <div className="p-4 rounded-lg bg-[#141416] border border-[#3F3F46] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FAFAFA] capitalize">
                    Suggested Action: {intervention.executed_action.replace(/_/g, ' ')}
                  </span>
                  <span className="tabular-nums text-[#A1A1AA]">
                    Mastery: {Math.round(intervention.mastery_probability * 100)}%
                  </span>
                </div>
                <p className="text-[#A1A1AA]">{intervention.reason}</p>
                {intervention.recommended_question && (
                  <div className="pt-2 border-t border-[#27272A] space-y-1.5">
                    <div className="text-[#FAFAFA] font-medium">{intervention.recommended_question.question_text}</div>
                    <button
                      onClick={() => onStartTest(intervention.concept_id)}
                      className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                    >
                      Answer Question <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Spoken / Text Concept Check */}
            <div className="p-5 rounded-lg bg-[#141416] border border-[#27272A] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium uppercase tracking-wider text-[#71717A]">
                  Explain in Your Own Words
                </h3>
                <span className="text-[11px] text-[#71717A]">Local Whisper ASR</span>
              </div>

              <select
                value={voiceConceptId}
                onChange={(e) => setVoiceConceptId(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-xs text-[#FAFAFA]"
              >
                {subjects.flatMap((s) =>
                  s.topics.flatMap((t) =>
                    t.concepts.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))
                  )
                )}
              </select>

              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={evaluatingVoice}
                className={`w-full py-2 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
                  isRecording
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                }`}
              >
                {evaluatingVoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Transcribing with Whisper &amp; Evaluating...
                  </>
                ) : isRecording ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Stop &amp; Submit Recording
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Record Voice Explanation
                  </>
                )}
              </button>

              {isRecording && (
                <div className="p-2.5 rounded-md bg-[#1F1215] border border-[#5B2126] text-[#FCA5A5] text-xs">
                  Listening... Speak your explanation, then click &quot;Stop &amp; Submit Recording&quot;.
                </div>
              )}

              <form onSubmit={submitTypedExplanation} className="space-y-2">
                <textarea
                  rows={2}
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  placeholder="Or type your explanation here..."
                  className="w-full px-3 py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] text-xs text-[#FAFAFA] placeholder-[#71717A]"
                />
                <button
                  type="submit"
                  disabled={evaluatingVoice || !typedAnswer.trim()}
                  className="w-full py-2 rounded-md bg-[#0D0D0E] border border-[#27272A] hover:border-[#3F3F46] text-xs text-[#FAFAFA] font-medium disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {evaluatingVoice ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                  Submit &amp; Evaluate Text
                </button>
              </form>

              {voiceResult && (
                <div className="p-4 rounded-md bg-[#0D0D0E] border border-[#27272A] space-y-3 text-xs tabular-nums">
                  <div className="flex items-center justify-between border-b border-[#27272A] pb-2">
                    <span className="font-semibold text-[#FAFAFA]">Evaluation &amp; Suggestions (+20 XP)</span>
                    <span className="text-[11px] text-[#71717A]">
                      Speech Conf: {Math.round(voiceResult.asr_confidence * 100)}%
                    </span>
                  </div>

                  {voiceResult.transcript && (
                    <div className="text-[#A1A1AA]">
                      <span className="text-[#71717A]">Your answer: </span>
                      &ldquo;{voiceResult.transcript}&rdquo;
                    </div>
                  )}

                  {voiceResult.abstained && (
                    <div className="p-2.5 rounded bg-[#1F1215] border border-[#5B2126] text-[#FCA5A5]">
                      Speech confidence was too low for a fair grade. Your mastery was not penalized and this was flagged for teacher review.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2.5 rounded bg-[#141416] border border-[#27272A]">
                      <div className="text-[11px] text-[#71717A]">Subject Mastery</div>
                      <div className="text-lg font-semibold text-[#FAFAFA]">
                        {Math.round(voiceResult.academic_score * 100)}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-[#141416] border border-[#27272A]">
                      <div className="text-[11px] text-[#71717A]">Communication Clarity</div>
                      <div className="text-lg font-semibold text-[#FAFAFA]">
                        {Math.round(voiceResult.communication_score * 100)}%
                      </div>
                    </div>
                  </div>

                  <p className="text-[#FAFAFA]">{voiceResult.semantic_feedback}</p>

                  {Object.keys(voiceResult.grammar_metrics || {}).length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      {Object.entries(voiceResult.grammar_metrics).map(([k, v]) => (
                        <div key={k} className="px-2 py-1 rounded bg-[#141416] border border-[#27272A] flex justify-between">
                          <span className="capitalize text-[#71717A]">{k}</span>
                          <span className="text-[#FAFAFA] font-medium">{Math.round(v * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {voiceResult.grammar_errors && voiceResult.grammar_errors.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-[#27272A]">
                      <div className="text-[11px] font-medium text-[#A1A1AA]">Communication Suggestions:</div>
                      {voiceResult.grammar_errors.map((err, i) => (
                        <div key={i} className="text-[11px] text-[#A1A1AA]">
                          • {err.detail} — <span className="text-[#FAFAFA]">{err.suggestion}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#27272A]">
                    <button
                      onClick={() => onOpenConceptStudy(voiceResult.concept_id)}
                      className="px-2.5 py-1 rounded bg-[#141416] border border-[#27272A] text-[#FAFAFA] hover:border-[#3F3F46]"
                    >
                      Read Study Notes
                    </button>
                    <button
                      onClick={() => onStartTest(voiceResult.concept_id)}
                      className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                    >
                      Practice Quiz
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
