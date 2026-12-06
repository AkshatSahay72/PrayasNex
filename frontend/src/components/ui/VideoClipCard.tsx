import React from 'react';
import { Clock, Play } from 'lucide-react';
import { PrimaryButton } from './Buttons';
import { MasteryBadge } from './MasteryBadge';

interface VideoClipCardProps {
  thumbnailUrl?: string;
  lectureTitle: string;
  conceptName: string;
  tStart: number;
  tEnd: number;
  reason?: string;
  status?: string;
  mastery?: number;
  onWatch: () => void;
}

const formatTime = (sec: number) => {
  const sTotal = Math.max(0, Math.floor(sec));
  const m = Math.floor(sTotal / 60);
  const s = sTotal % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const VideoClipCard: React.FC<VideoClipCardProps> = ({
  thumbnailUrl,
  lectureTitle,
  conceptName,
  tStart,
  tEnd,
  reason,
  status,
  mastery,
  onWatch,
}) => {
  const durationSec = Math.max(1, Math.round(tEnd - tStart));

  return (
    <div className="rounded-2xl border border-[var(--pn-border)] bg-[var(--pn-surface)] p-4 shadow-[var(--pn-shadow-sm)] hover:-translate-y-0.5 hover:shadow-[var(--pn-shadow-md)] transition-all duration-200 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
      {thumbnailUrl && (
        <div className="relative w-full sm:w-36 h-24 sm:h-20 rounded-xl overflow-hidden bg-[var(--pn-surface-subtle)] shrink-0 border border-[var(--pn-border)]">
          <img
            src={thumbnailUrl}
            alt={lectureTitle}
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-[#182230]/85 text-white text-[10px] font-mono tabular-nums">
            {formatTime(durationSec)}
          </span>
        </div>
      )}

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)]">
            {conceptName}
          </span>
          {status && <MasteryBadge status={status} mastery={mastery} />}
        </div>
        <div className="text-xs text-[var(--pn-text-secondary)] truncate">{lectureTitle}</div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--pn-text-secondary)] tabular-nums">
          <span className="inline-flex items-center gap-1 font-medium text-[#3B82F6] dark:text-[#7CAEFF]">
            <Clock className="w-3 h-3" />
            {formatTime(tStart)} – {formatTime(tEnd)}
          </span>
          <span>Clip duration: {formatTime(durationSec)}</span>
        </div>
        {reason && (
          <p className="text-xs text-[var(--pn-text-secondary)] leading-relaxed">{reason}</p>
        )}
      </div>

      <PrimaryButton
        size="sm"
        onClick={onWatch}
        leftIcon={<Play className="w-3.5 h-3.5" />}
        className="shrink-0 w-full sm:w-auto"
      >
        Watch Clip
      </PrimaryButton>
    </div>
  );
};
