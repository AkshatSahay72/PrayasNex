import React, { useEffect, useState } from 'react';
import { DoorOpen, KeyRound, LogOut, Users } from 'lucide-react';
import { apiClient } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { StudentRoomItem } from '../types';
import { DashboardCard } from '../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../components/ui/EmptyState';

export const MyRoomsPage: React.FC = () => {
  const { showToast } = useToast();
  const [rooms, setRooms] = useState<StudentRoomItem[]>([]);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient.getMyRooms();
      setRooms(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load your rooms.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    try {
      setJoining(true);
      const joined = await apiClient.joinRoom(code.trim().toUpperCase());
      setRooms((prev) => [joined, ...prev]);
      setCode('');
      showToast(`Joined "${joined.name}"`, { variant: 'success' });
    } catch (err: any) {
      showToast('Could not join room', { description: err?.message, variant: 'error' });
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async (room: StudentRoomItem) => {
    try {
      setLeavingId(room.id);
      await apiClient.leaveRoom(room.id);
      setRooms((prev) => prev.filter((r) => r.id !== room.id));
      showToast(`Left "${room.name}"`, { variant: 'success' });
    } catch (err: any) {
      showToast('Could not leave room', { description: err?.message, variant: 'error' });
    } finally {
      setLeavingId(null);
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={2} rows={3} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load your rooms"
        description={error}
        action={<PrimaryButton onClick={loadRooms}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Classrooms &amp; Mentorship
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          My Rooms
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Join a teacher&apos;s room using a room code (`ROOM-XXXXXX`) to receive assigned courses and guidance.
        </p>
      </header>

      <DashboardCard
        title="Join a Room"
        subtitle="Enter the room code shared by your instructor"
        tone="cream"
      >
        <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-3 pt-1">
          <div className="relative flex-1">
            <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-[var(--pn-text-secondary)]" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ROOM-XXXXXX"
              className="w-full rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] pl-10 pr-4 py-2.5 text-sm font-mono uppercase text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>
          <PrimaryButton type="submit" loading={joining} leftIcon={<DoorOpen className="w-4 h-4" />}>
            Join Room
          </PrimaryButton>
        </form>
      </DashboardCard>

      <DashboardCard title="Joined Rooms" subtitle="Active classrooms you belong to">
        {rooms.length === 0 ? (
          <EmptyState
            bookAccent={false}
            icon={<Users className="w-6 h-6" />}
            title="You haven't joined any rooms yet"
            description="Ask your teacher for a ROOM-XXXXXX code above, or browse Find a Teacher to request to join."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rooms.map((room) => (
              <div
                key={room.id}
                className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-[var(--pn-navy)] dark:text-[#F1F5F9]">{room.name}</h3>
                    <span className="rounded-lg border border-[var(--pn-border)] bg-[var(--pn-surface)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#3B82F6]">
                      {room.code}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--pn-text-secondary)]">
                    Instructor: <span className="font-semibold text-[var(--pn-text)]">{room.teacher_name}</span>
                  </p>
                  {room.description && (
                    <p className="text-xs text-[var(--pn-text-secondary)]">{room.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--pn-border)]">
                  <span className="text-[11px] text-[var(--pn-text-secondary)]">
                    Joined {new Date(room.joined_at).toLocaleDateString()}
                  </span>
                  <SecondaryButton
                    size="sm"
                    loading={leavingId === room.id}
                    onClick={() => handleLeave(room)}
                    leftIcon={<LogOut className="w-3.5 h-3.5" />}
                  >
                    Leave
                  </SecondaryButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </DashboardCard>
    </div>
  );
};
