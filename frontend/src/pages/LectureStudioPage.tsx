import React, { useEffect, useState, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Search,
  Sparkles,
  Video,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  InterventionDecision,
  LectureDetail,
  LectureSegment,
  RecommendedClip,
  SubjectDetail,
  YouTubeSearchResult,
} from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { VideoClipCard } from '../components/ui/VideoClipCard';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

interface LectureStudioPageProps {
  onStartTest: (conceptId: string) => void;
  onOpenConceptStudy: (conceptId: string) => void;
}

const formatTime = (sec: number) => {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const LectureStudioPage: React.FC<LectureStudioPageProps> = ({
  onStartTest,
  onOpenConceptStudy,
}) => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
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
  const [clipCompletedNotice, setClipCompletedNotice] = useState(false);

  const [ytQuery, setYtQuery] = useState('gradient descent machine learning lecture');
  const [ytResults, setYtResults] = useState<YouTubeSearchResult[]>([]);
  const [searchingYt, setSearchingYt] = useState(false);
  const [ingestingUrl, setIngestingUrl] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState('topic.ml.optimization');

  const [intervention, setIntervention] = useState<InterventionDecision | null>(null);
  const [activeConceptId, setActiveConceptId] = useState('ml.optimization.gradient_descent');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pre-lecture 5-min diagnostic
  const [showPreDiag, setShowPreDiag] = useState(false);
  const [preDiagPrompts, setPreDiagPrompts] = useState<
    { concept_id: string; concept_name: string; prompt: string; t_start: number; t_end: number }[]
  >([]);
  const [preDiagAnswers, setPreDiagAnswers] = useState<Record<string, string>>({});
  const [preDiagSubmitting, setPreDiagSubmitting] = useState(false);

  const ytPlayerRef = useRef<any>(null);
  const playerContainerId = 'prayasnex-yt-player';

  const selectLecture = async (lec: LectureDetail) => {
    setActiveLecture(lec);
    setCurrentTime(0);
    setSeekStart(0);
    setSeekEnd(null);
    setActiveClipName(null);
    setClipCompletedNotice(false);
    if (lec.segments.length > 0) setActiveConceptId(lec.segments[0].concept_id);

    try {
      const clips = await apiClient.getRecommendedClips(lec.id, STUDENT_ID);
      setRecommendedClips(clips);
      if (clips.length > 0) {
        const top = clips[0];
        setSeekStart(Math.floor(top.t_start));
        setSeekEnd(Math.floor(top.t_end));
        setCurrentTime(top.t_start);
        setActiveClipName(top.concept_name);
        setActiveConceptId(top.concept_id);
      }
    } catch {
      setRecommendedClips([]);
    }
  };

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        setLoading(true);
        const [subjs, lecs] = await Promise.all([
          apiClient.getSubjects(STUDENT_ID).catch(() => []),
          apiClient.getLectures(undefined, STUDENT_ID),
        ]);
        if (!active) return;
        setSubjects(subjs);
        setLectures(lecs);
        if (subjs[0]?.topics[0]?.id) setSelectedTopicId(subjs[0].topics[0].id);
        if (lecs.length > 0) await selectLecture(lecs[0]);
      } catch (err: any) {
        if (active) setErrorMsg(err?.message || 'Failed to load lectures.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadInitial();
    return () => {
      active = false;
    };
  }, [STUDENT_ID]);

  // Live YouTube IFrame Player API Sync + Auto-Pause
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
      // ignore transient
    }
  };

  const jumpToClip = (tStart: number, conceptId?: string, tEnd?: number, conceptName?: string) => {
    setFocusedClipMode(true);
    setSeekStart(Math.floor(tStart));
    setSeekEnd(tEnd !== undefined ? Math.floor(tEnd) : null);
    setCurrentTime(tStart);
    setActiveClipName(conceptName || null);
    setClipCompletedNotice(false);
    if (conceptId) {
      setActiveConceptId(conceptId);
      triggerIntervention(conceptId, tStart);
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
      setErrorMsg(err?.message || 'YouTube search failed.');
    } finally {
      setSearchingYt(false);
    }
  };

  const handleIngestLecture = async (yt: YouTubeSearchResult) => {
    setIngestingUrl(yt.url);
    setErrorMsg(null);
    try {
      const newLec = await apiClient.ingestYouTubeLecture({
        topic_id: selectedTopicId,
        youtube_url: yt.url,
        title: yt.title,
        run_whisper: true,
      });
      setLectures((prev) => [newLec, ...prev]);
      await selectLecture(newLec);
      setYtResults([]);
      showToast('Lecture indexed with Whisper segments', { variant: 'success' });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Lecture ingestion failed.');
    } finally {
      setIngestingUrl(null);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={0} rows={4} />;
  }

  const allTopics = subjects.flatMap((s) => s.topics);
  const activeSegments: LectureSegment[] = activeLecture
    ? activeLecture.segments.filter((s) => currentTime >= s.t_start && currentTime < s.t_end)
    : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
            Targeted Video Learning
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
            Lectures
          </h1>
          <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
            Watch only the exact concept-aligned lecture clips you need, inspect timestamped transcripts, and check readiness before moving on.
          </p>
        </div>

        {activeLecture && (
          <PrimaryButton
            size="sm"
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            onClick={async () => {
              const prompts = await apiClient.getPreLectureDiagnostic(activeLecture.id).catch(() => []);
              setPreDiagPrompts(prompts);
              setShowPreDiag((p) => !p);
            }}
          >
            5-Min Pre-Lecture Check
          </PrimaryButton>
        )}
      </header>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#FFF0E6] dark:bg-[#38261E] border border-[#E45D5D]/35 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Pre-Lecture Diagnostic Gate */}
      {showPreDiag && preDiagPrompts.length > 0 && (
        <DashboardCard
          title="Pre-Lecture Diagnostic Gate"
          subtitle="Briefly explain these concepts so we can tailor your recommended lecture clips"
          tone="sky"
          action={
            <SecondaryButton size="sm" onClick={() => setShowPreDiag(false)}>
              Close
            </SecondaryButton>
          }
        >
          <div className="space-y-4">
            {preDiagPrompts.map((p) => (
              <div key={p.concept_id} className="space-y-1.5 text-xs">
                <label className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] block">
                  {p.prompt}
                </label>
                <input
                  type="text"
                  value={preDiagAnswers[p.concept_id] || ''}
                  onChange={(e) =>
                    setPreDiagAnswers((prev) => ({ ...prev, [p.concept_id]: e.target.value }))
                  }
                  placeholder="Write a 1–2 sentence explanation..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
                />
              </div>
            ))}
            <PrimaryButton
              size="sm"
              loading={preDiagSubmitting}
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
                  if (activeLecture) await selectLecture(activeLecture);
                  await refreshUser();
                  setShowPreDiag(false);
                  showToast('Clip recommendations updated', { variant: 'success' });
                } finally {
                  setPreDiagSubmitting(false);
                }
              }}
            >
              Update Recommended Clips
            </PrimaryButton>
          </div>
        </DashboardCard>
      )}

      {/* Search & Ingest YouTube Lectures */}
      <DashboardCard title="Discover & Index YouTube Lectures" padding="sm">
        <div className="space-y-4">
          <form onSubmit={handleSearchYouTube} className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-xs font-medium text-[var(--pn-text)]"
            >
              {allTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  Topic: {t.name}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--pn-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ytQuery}
                onChange={(e) => setYtQuery(e.target.value)}
                placeholder="Search YouTube lectures to index by concept..."
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
              />
            </div>
            <PrimaryButton type="submit" loading={searchingYt} leftIcon={<Search className="w-3.5 h-3.5" />}>
              Search
            </PrimaryButton>
          </form>

          {ytResults.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ytResults.map((yt) => (
                <div
                  key={yt.video_id}
                  className="flex gap-3 p-3 rounded-2xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] items-center"
                >
                  <img
                    src={yt.thumbnail}
                    alt={yt.title}
                    className="w-24 h-16 object-cover rounded-xl shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-xs font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] truncate">
                      {yt.title}
                    </div>
                    <div className="text-[11px] text-[var(--pn-text-secondary)] tabular-nums">
                      {yt.channel} · {formatTime(yt.duration_seconds)}
                    </div>
                    <SecondaryButton
                      size="sm"
                      disabled={ingestingUrl !== null}
                      loading={ingestingUrl === yt.url}
                      onClick={() => handleIngestLecture(yt)}
                    >
                      {ingestingUrl === yt.url ? 'Indexing...' : 'Index Lecture Clips'}
                    </SecondaryButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DashboardCard>

      {!activeLecture ? (
        <EmptyState
          bookAccent={false}
          icon={<Video className="w-6 h-6" />}
          title="No lectures indexed yet"
          description="Search YouTube above to ingest a lecture and generate concept-aligned clips."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Video Player + Recommended Clips */}
          <div className="lg:col-span-7 space-y-6">
            <DashboardCard padding="md">
              <div className="space-y-4">
                {focusedClipMode && seekEnd !== null && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--pn-sky)] border border-[#3B82F6]/20 flex items-center justify-between gap-3 text-xs tabular-nums">
                    <div>
                      <span className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        Focused Clip{activeClipName ? `: ${activeClipName}` : ''}
                      </span>
                      <span className="text-[var(--pn-text-secondary)] ml-2">
                        ({formatTime(seekStart)} – {formatTime(seekEnd)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFocusedClipMode(false)}
                      className="font-semibold text-[#3B82F6] hover:underline shrink-0"
                    >
                      Watch full video
                    </button>
                  </div>
                )}

                <div className="rounded-2xl overflow-hidden border border-[var(--pn-border)] bg-black aspect-video">
                  <div id={playerContainerId} className="w-full h-full" />
                </div>

                {clipCompletedNotice && (
                  <div className="p-3.5 rounded-xl bg-[var(--pn-mint)] border border-[#16A36A]/30 flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      Clip finished. Check your understanding before moving on.
                    </span>
                    <PrimaryButton size="sm" onClick={() => onStartTest(activeConceptId)}>
                      Quick Quiz
                    </PrimaryButton>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9] truncate">
                    {activeLecture.title}
                  </h2>
                  <span className="text-xs text-[var(--pn-text-secondary)] tabular-nums shrink-0">
                    {formatTime(currentTime)} / {formatTime(activeLecture.duration_seconds)}
                  </span>
                </div>

                {lectures.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {lectures.map((lec) => (
                      <button
                        key={lec.id}
                        type="button"
                        onClick={() => selectLecture(lec)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
                          lec.id === activeLecture.id
                            ? 'bg-[var(--pn-sky)] border-[#3B82F6] text-[#1D4ED8] dark:text-[#7CAEFF]'
                            : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)] text-[var(--pn-text-secondary)]'
                        }`}
                      >
                        {lec.title.slice(0, 38)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </DashboardCard>

            {/* Recommended Clips */}
            <div className="space-y-3">
              <h3 className="text-base font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                Recommended Clips for Your Concept Gaps
              </h3>
              {recommendedClips.length === 0 ? (
                <DashboardCard>
                  <p className="text-xs text-[var(--pn-text-secondary)]">
                    All concepts covered in this lecture are currently mastered.
                  </p>
                </DashboardCard>
              ) : (
                <div className="space-y-3">
                  {recommendedClips.map((clip) => (
                    <VideoClipCard
                      key={clip.segment_id}
                      thumbnailUrl={`https://img.youtube.com/vi/${activeLecture.youtube_video_id}/hqdefault.jpg`}
                      lectureTitle={activeLecture.title}
                      conceptName={clip.concept_name}
                      tStart={clip.t_start}
                      tEnd={clip.t_end}
                      reason={clip.reason}
                      status={clip.status}
                      mastery={clip.mastery}
                      onWatch={() =>
                        jumpToClip(clip.t_start, clip.concept_id, clip.t_end, clip.concept_name)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Active Concepts, Adaptive Intervention & Timestamped Transcript */}
          <div className="lg:col-span-5 space-y-6">
            <DashboardCard
              title="Concepts in This Lecture"
              subtitle={`Active at ${formatTime(currentTime)} · ${activeLecture.segments.length} segments`}
            >
              <div className="space-y-3">
                {(activeSegments.length > 0 ? activeSegments : activeLecture.segments).map((seg) => (
                  <div
                    key={seg.id}
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      activeSegments.some((a) => a.id === seg.id)
                        ? 'bg-[var(--pn-sky)] border-[#3B82F6]/40'
                        : 'bg-[var(--pn-surface-subtle)] border-[var(--pn-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {seg.concept_name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          jumpToClip(seg.t_start, seg.concept_id, seg.t_end, seg.concept_name)
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#3B82F6] hover:underline tabular-nums"
                      >
                        <Clock className="w-3 h-3" />
                        {formatTime(seg.t_start)} – {formatTime(seg.t_end)}
                      </button>
                    </div>
                    <p className="text-xs text-[var(--pn-text-secondary)] leading-relaxed">
                      {seg.summary}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <SecondaryButton size="sm" onClick={() => onOpenConceptStudy(seg.concept_id)}>
                        Study Guide
                      </SecondaryButton>
                      <PrimaryButton size="sm" onClick={() => onStartTest(seg.concept_id)}>
                        Practice Quiz
                      </PrimaryButton>
                      <SecondaryButton
                        size="sm"
                        onClick={() => triggerIntervention(seg.concept_id, seg.t_start)}
                      >
                        Check Readiness
                      </SecondaryButton>
                    </div>
                  </div>
                ))}
              </div>
            </DashboardCard>

            {intervention && (
              <DashboardCard
                title="Adaptive Intervention"
                subtitle={`Executed: ${intervention.executed_action.replace(/_/g, ' ')}`}
                tone="lavender"
              >
                <div className="space-y-3 text-xs">
                  <div className="font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9] tabular-nums">
                    Current Mastery Probability: {Math.round(intervention.mastery_probability * 100)}%
                  </div>
                  <p className="text-[var(--pn-text-secondary)] leading-relaxed">{intervention.reason}</p>
                  {intervention.recommended_question && (
                    <div className="p-3 rounded-xl bg-[var(--pn-surface)] border border-[var(--pn-border)] space-y-2">
                      <div className="font-semibold text-[var(--pn-text)]">
                        {intervention.recommended_question.question_text}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartTest(intervention.concept_id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#3B82F6] hover:underline"
                      >
                        Answer Question <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </DashboardCard>
            )}

            {activeLecture.transcript && activeLecture.transcript.length > 0 && (
              <DashboardCard title="Timestamped Transcript" subtitle="Click any timestamp to jump to that segment">
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
                  {activeLecture.transcript.map((seg, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => jumpToClip(seg.start, activeConceptId, seg.end)}
                      className="w-full text-left p-2.5 rounded-xl bg-[var(--pn-surface-subtle)] hover:bg-[var(--pn-sky)]/50 border border-[var(--pn-border)] flex items-start gap-2.5"
                    >
                      <span className="font-mono font-semibold text-[#3B82F6] tabular-nums shrink-0">
                        {formatTime(seg.start)}
                      </span>
                      <span className="text-[var(--pn-text)] leading-relaxed">{seg.text}</span>
                    </button>
                  ))}
                </div>
              </DashboardCard>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
