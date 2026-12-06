import React, { useEffect, useState } from 'react';
import { Moon, Sun, UserCheck } from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import type { MentorItem, StudentPreferences } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { LoadingSkeleton } from '../components/ui/EmptyState';

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const { isDark, setTheme } = useTheme();
  const { showToast } = useToast();
  const studentId = user?.id || 'demo-student-1';

  const [mentors, setMentors] = useState<MentorItem[]>([]);
  const [selectedMentorId, setSelectedMentorId] = useState<string>(user?.assigned_teacher_id || '');
  const [prefs, setPrefs] = useState<StudentPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingMentor, setSavingMentor] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const [mList, prefData] = await Promise.all([
          apiClient.getMentors().catch(() => []),
          apiClient.getPreferences(studentId).catch(() => null),
        ]);
        if (!active) return;
        setMentors(mList);
        setPrefs(prefData);
        setSelectedMentorId(user?.assigned_teacher_id || '');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [studentId, user?.assigned_teacher_id]);

  const handleAssignMentor = async () => {
    if (!selectedMentorId) return;
    setSavingMentor(true);
    try {
      await apiClient.assignMentor(studentId, selectedMentorId);
      await refreshUser();
      showToast('Assigned mentor updated', { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to assign mentor', { description: err?.message, variant: 'error' });
    } finally {
      setSavingMentor(false);
    }
  };

  const handleTogglePref = async (key: keyof StudentPreferences) => {
    if (!prefs) return;
    const nextVal = !prefs[key];
    try {
      const updated = await apiClient.updatePreferences(studentId, { [key]: nextVal });
      setPrefs(updated);
      showToast('Learning preference saved', { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to update preference', { description: err?.message, variant: 'error' });
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={0} rows={3} />;
  }

  const assignedMentor = mentors.find((m) => m.id === (user?.assigned_teacher_id || selectedMentorId));

  return (
    <div className="space-y-7 max-w-4xl">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Account &amp; Learning Preferences
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Manage your profile, mentor assignment, adaptive lecture preferences, and visual theme.
        </p>
      </header>

      {/* Profile Summary */}
      <DashboardCard title="Student Profile" subtitle="Your verified account details">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)]">
            <div className="text-xs text-[var(--pn-text-secondary)]">Full Name</div>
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

      {/* Assigned Teacher / Mentor */}
      <DashboardCard
        title="Assigned Teacher & Mentor"
        subtitle="Connect with an instructor to receive targeted concept guidance"
      >
        <div className="space-y-4">
          {assignedMentor && (
            <div className="p-3.5 rounded-xl bg-[var(--pn-mint)] border border-[#16A36A]/25 flex items-center gap-3 text-xs">
              <UserCheck className="w-4 h-4 text-[#16A36A] shrink-0" />
              <span>
                Currently assigned to <strong>{assignedMentor.name}</strong> ({assignedMentor.email})
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedMentorId}
              onChange={(e) => setSelectedMentorId(e.target.value)}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--pn-bg)] border border-[var(--pn-border)] text-sm text-[var(--pn-text)]"
            >
              <option value="">Select a teacher / mentor...</option>
              {mentors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
            <PrimaryButton
              onClick={handleAssignMentor}
              loading={savingMentor}
              disabled={!selectedMentorId}
            >
              Save Mentor
            </PrimaryButton>
          </div>
        </div>
      </DashboardCard>

      {/* Learning & Intervention Preferences */}
      {prefs && (
        <DashboardCard
          title="Learning & Intervention Preferences"
          subtitle="Stored directly in your StudentPreference profile"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              ['enable_in_lecture_quizzes', 'In-lecture readiness quizzes'],
              ['enable_auto_pause_prereq', 'Auto-pause for weak prerequisites'],
              ['enable_concept_highlighting', 'Highlight active lecture concepts'],
              ['enable_spoken_prompts', 'Spoken reflection prompts'],
              ['enable_supplementary_exercises', 'Supplementary practice exercises'],
              ['voice_consent_given', 'Microphone voice recording consent'],
              ['prefer_typing_fallback', 'Prefer typed explanations over voice'],
            ].map(([key, label]) => {
              const checked = Boolean(prefs[key as keyof StudentPreferences]);
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--pn-surface-subtle)] border border-[var(--pn-border)] cursor-pointer hover:border-[#3B82F6]/40"
                >
                  <span className="font-medium text-[var(--pn-text)]">{label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleTogglePref(key as keyof StudentPreferences)}
                    className="w-4 h-4 accent-[#3B82F6] rounded"
                  />
                </label>
              );
            })}
          </div>
        </DashboardCard>
      )}

      {/* Appearance & Account */}
      <DashboardCard title="Theme Preference" subtitle="Choose between the Warm Light Academic theme and Dark Mode">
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
