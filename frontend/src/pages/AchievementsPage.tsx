import React, { useEffect, useState } from 'react';
import { Award, Flame, RotateCcw, TrendingUp, Zap } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { GamificationProfile, RetestItem, StudentDashboard } from '../types';
import { DashboardCard, MetricCard, ProgressCard } from '../components/ui/Cards';
import { AchievementCard } from '../components/ui/AchievementCard';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

export const AchievementsPage: React.FC = () => {
  const { user } = useAuth();
  const studentId = user?.id || 'demo-student-1';

  const [gamification, setGamification] = useState<GamificationProfile | null>(null);
  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [retests, setRetests] = useState<RetestItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [gam, dash, ret] = await Promise.all([
          apiClient.getGamification(studentId),
          apiClient.getDashboard(studentId).catch(() => null),
          apiClient.getRetestHistory(studentId).catch(() => []),
        ]);
        if (!active) return;
        setGamification(gam);
        setDashboard(dash);
        setRetests(ret);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [studentId]);

  if (loading || !gamification) {
    return <LoadingSkeleton cards={4} rows={2} />;
  }

  const totalAttempts = dashboard?.total_attempts ?? 0;
  const streak = totalAttempts === 0 && gamification.xp === 0 ? 0 : gamification.streak_days;
  const levelPct = (gamification.xp_into_level / Math.max(1, gamification.xp_for_next_level)) * 100;
  const unlockedCount = gamification.badges.filter((b) => b.unlocked).length;

  return (
    <div className="space-y-7">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Growth Mindset Milestones
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Achievements
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)] max-w-2xl">
          Earn XP by practicing concepts, explaining ideas aloud, and turning mistakes into mastery.
        </p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total XP"
          value={`${gamification.xp} XP`}
          helper={`Level ${gamification.level}`}
          icon={<Zap className="w-5 h-5" />}
          tone="sky"
        />
        <MetricCard
          label="Current Level"
          value={`Level ${gamification.level}`}
          helper={`${gamification.xp_for_next_level - gamification.xp_into_level} XP to Level ${gamification.level + 1}`}
          icon={<Award className="w-5 h-5" />}
          tone="lavender"
        />
        <MetricCard
          label="Learning Streak"
          value={`${streak} ${streak === 1 ? 'day' : 'days'}`}
          helper={streak === 0 ? 'Complete a session to start' : 'Active study streak'}
          icon={<Flame className="w-5 h-5 text-[#E5A13B]" />}
          tone="peach"
        />
        <MetricCard
          label="Comeback XP Fixes"
          value={gamification.mistakes_learned_from}
          helper="Mistakes resolved (+25 XP each)"
          icon={<RotateCcw className="w-5 h-5 text-[#16A36A]" />}
          tone="mint"
        />
      </section>

      <ProgressCard
        title={`Level ${gamification.level} Progress`}
        subtitle={`${unlockedCount} of ${gamification.badges.length} badges unlocked`}
        percent={levelPct}
        rightLabel={`${gamification.xp_into_level} / ${gamification.xp_for_next_level} XP`}
      />

      <DashboardCard
        title="Academic Badges"
        subtitle="Unlocked automatically as you reach real learning milestones"
      >
        {gamification.badges.length === 0 ? (
          <EmptyState
            title="No badges configured yet"
            description="Practice concepts and complete voice explanations to unlock milestones."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gamification.badges.map((badge) => (
              <AchievementCard key={badge.id} badge={badge} highlight />
            ))}
          </div>
        )}
      </DashboardCard>

      {retests.length > 0 && (
        <DashboardCard
          title="Comeback & Retest Gains"
          subtitle="Verified mastery improvements from revisiting weak concepts"
        >
          <div className="space-y-2.5">
            {retests.slice(0, 5).map((r) => {
              const delta = Math.round(r.delta_score * 100);
              return (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] flex items-center justify-between gap-3 text-xs tabular-nums"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TrendingUp className="w-4 h-4 text-[#16A36A] shrink-0" />
                    <span className="font-semibold text-[var(--pn-navy)] dark:text-[var(--pn-text)] truncate">
                      {r.concept_name}
                    </span>
                  </div>
                  <span className="font-semibold text-[#16A36A]">
                    {Math.round(r.baseline_score * 100)}% → {Math.round(r.new_score * 100)}% ({delta >= 0 ? `+${delta}%` : `${delta}%`})
                  </span>
                </div>
              );
            })}
          </div>
        </DashboardCard>
      )}
    </div>
  );
};
