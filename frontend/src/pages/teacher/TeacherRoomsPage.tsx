import React, { useEffect, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type { JoinRequestItem, RoomDetail, RoomSummary } from '../../types';
import { DashboardCard } from '../../components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '../../components/ui/Buttons';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

export const TeacherRoomsPage: React.FC = () => {
  const { showToast } = useToast();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomDetail | null>(null);
  const [requests, setRequests] = useState<JoinRequestItem[]>([]);
  const [approveRoomChoice, setApproveRoomChoice] = useState<Record<string, string>>({});

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async (keepRoomId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const [rms, reqs] = await Promise.all([
        apiClient.getTeacherRooms(false),
        apiClient.getTeacherJoinRequests('pending'),
      ]);
      setRooms(rms);
      setRequests(reqs);

      const targetId = keepRoomId && rms.some((r) => r.id === keepRoomId) ? keepRoomId : rms[0]?.id;
      if (targetId) {
        const detail = await apiClient.getTeacherRoomDetail(targetId);
        setSelectedRoom(detail);
      } else {
        setSelectedRoom(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load rooms.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectRoom = async (roomId: string) => {
    try {
      const detail = await apiClient.getTeacherRoomDetail(roomId);
      setSelectedRoom(detail);
    } catch (err: any) {
      showToast('Failed to load room roster', { description: err?.message, variant: 'error' });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setCreating(true);
      const created = await apiClient.createTeacherRoom({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      setName('');
      setDescription('');
      showToast(`Room "${created.name}" created (${created.code})`, { variant: 'success' });
      await loadAll(created.id);
    } catch (err: any) {
      showToast('Failed to create room', { description: err?.message, variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = (room: RoomSummary) => {
    navigator.clipboard.writeText(room.code);
    setCopiedCodeId(room.id);
    showToast(`Copied ${room.code}`, { variant: 'success' });
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const handleRegenerate = async (roomId: string) => {
    try {
      const updated = await apiClient.regenerateRoomCode(roomId);
      setRooms((prev) => prev.map((r) => (r.id === roomId ? updated : r)));
      if (selectedRoom?.id === roomId) {
        setSelectedRoom({ ...selectedRoom, code: updated.code });
      }
      showToast(`New room code: ${updated.code}`, { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to regenerate code', { description: err?.message, variant: 'error' });
    }
  };

  const handleArchive = async (roomId: string) => {
    try {
      await apiClient.archiveTeacherRoom(roomId);
      showToast('Room archived', { variant: 'success' });
      await loadAll();
    } catch (err: any) {
      showToast('Failed to archive room', { description: err?.message, variant: 'error' });
    }
  };

  const handleRemoveStudent = async (roomId: string, studentId: string) => {
    try {
      await apiClient.removeStudentFromRoom(roomId, studentId);
      showToast('Student removed from room', { variant: 'success' });
      await loadAll(roomId);
    } catch (err: any) {
      showToast('Failed to remove student', { description: err?.message, variant: 'error' });
    }
  };

  const handleApprove = async (reqId: string) => {
    try {
      const chosenRoomId = approveRoomChoice[reqId] || undefined;
      const res = await apiClient.approveJoinRequest(reqId, chosenRoomId);
      showToast('Student approved and added to room', { variant: 'success' });
      await loadAll(res.room_id || selectedRoom?.id);
    } catch (err: any) {
      showToast('Failed to approve request', { description: err?.message, variant: 'error' });
    }
  };

  const handleReject = async (reqId: string) => {
    try {
      await apiClient.rejectJoinRequest(reqId);
      setRequests((prev) => prev.filter((r) => r.id !== reqId));
      showToast('Request rejected', { variant: 'success' });
    } catch (err: any) {
      showToast('Failed to reject request', { description: err?.message, variant: 'error' });
    }
  };

  if (loading) {
    return <LoadingSkeleton cards={3} rows={3} />;
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load Rooms"
        description={error}
        action={<PrimaryButton onClick={() => loadAll()}>Retry</PrimaryButton>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] dark:text-[#7CAEFF]">
          Classroom Management
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold font-heading text-[var(--pn-navy)] dark:text-[#F1F5F9]">
          Rooms
        </h1>
        <p className="text-sm text-[var(--pn-text-secondary)]">
          Create rooms, share join codes (`ROOM-XXXXXX`), manage student rosters, and review join requests.
        </p>
      </header>

      <DashboardCard title="Create a New Room" subtitle="Students join using the generated code" tone="cream">
        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Room name (e.g. CS101 Fall)"
            className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3.5 py-2.5 text-sm text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-3.5 py-2.5 text-sm text-[var(--pn-text)] focus:border-[#3B82F6] focus:outline-none"
          />
          <PrimaryButton type="submit" loading={creating} leftIcon={<Plus className="w-4 h-4" />}>
            Create Room
          </PrimaryButton>
        </form>
      </DashboardCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Rooms List */}
        <DashboardCard title="Your Rooms" subtitle={`${rooms.length} active room(s)`} className="lg:col-span-5">
          {rooms.length === 0 ? (
            <EmptyState
              bookAccent={false}
              icon={<Users className="w-6 h-6" />}
              title="No rooms yet"
              description="Create your first room above to generate a join code for students."
            />
          ) : (
            <div className="space-y-3">
              {rooms.map((room) => (
                <div
                  key={room.id}
                  onClick={() => handleSelectRoom(room.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    selectedRoom?.id === room.id
                      ? 'border-[#3B82F6] bg-[#EAF3FF]/50 dark:bg-[#1E2E47]/50'
                      : 'border-[var(--pn-border)] bg-[var(--pn-surface-subtle)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                        {room.name}
                      </div>
                      <div className="text-xs text-[var(--pn-text-secondary)]">
                        {room.student_count} {room.student_count === 1 ? 'student' : 'students'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <code className="rounded-lg border border-[var(--pn-border)] bg-[var(--pn-surface)] px-2 py-0.5 font-mono text-xs font-bold text-[#3B82F6]">
                        {room.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(room)}
                        className="rounded-lg p-1.5 text-[var(--pn-text-secondary)] hover:bg-[var(--pn-surface)]"
                        title="Copy code"
                      >
                        {copiedCodeId === room.id ? (
                          <Check className="w-3.5 h-3.5 text-[#16A36A]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerate(room.id)}
                        className="rounded-lg p-1.5 text-[var(--pn-text-secondary)] hover:bg-[var(--pn-surface)]"
                        title="Regenerate code"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchive(room.id)}
                        className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                        title="Archive room"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>

        {/* Selected Room Roster */}
        <DashboardCard
          title={selectedRoom ? `Roster: ${selectedRoom.name}` : 'Room Roster'}
          subtitle={selectedRoom ? `Code: ${selectedRoom.code}` : 'Select a room to view members'}
          className="lg:col-span-7"
        >
          {!selectedRoom ? (
            <EmptyState
              bookAccent={false}
              title="No room selected"
              description="Create or select a room on the left to manage its roster."
            />
          ) : selectedRoom.roster.length === 0 ? (
            <EmptyState
              bookAccent={false}
              title="No students in this room yet"
              description={`Share code ${selectedRoom.code} with your students so they can join.`}
            />
          ) : (
            <div className="space-y-2.5">
              {selectedRoom.roster.map((m) => (
                <div
                  key={m.student_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] px-4 py-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                      {m.name}
                    </div>
                    <div className="text-xs text-[var(--pn-text-secondary)]">
                      Level {m.level} · {m.xp} XP · Joined {new Date(m.joined_at).toLocaleDateString()}
                    </div>
                  </div>
                  <SecondaryButton
                    size="sm"
                    onClick={() => handleRemoveStudent(selectedRoom.id, m.student_id)}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Remove
                  </SecondaryButton>
                </div>
              ))}
            </div>
          )}
        </DashboardCard>
      </div>

      {/* Pending Join Requests */}
      <DashboardCard
        title="Pending Join Requests"
        subtitle={`${requests.length} pending request(s)`}
      >
        {requests.length === 0 ? (
          <EmptyState
            bookAccent={false}
            title="No pending join requests"
            description="Students who request to join via Find a Teacher will appear here."
          />
        ) : (
          <div className="space-y-3">
            {requests.map((jr) => (
              <div
                key={jr.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface-subtle)] p-4"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-sm text-[var(--pn-navy)] dark:text-[#F1F5F9]">
                    {jr.student_name || jr.student_id}
                  </div>
                  {jr.message && (
                    <p className="text-xs text-[var(--pn-text-secondary)]">&ldquo;{jr.message}&rdquo;</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {rooms.length > 0 && (
                    <select
                      value={approveRoomChoice[jr.id] || ''}
                      onChange={(e) =>
                        setApproveRoomChoice((prev) => ({ ...prev, [jr.id]: e.target.value }))
                      }
                      className="rounded-xl border border-[var(--pn-border)] bg-[var(--pn-surface)] px-2.5 py-1.5 text-xs text-[var(--pn-text)]"
                    >
                      <option value="">Default (General)</option>
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <PrimaryButton
                    size="sm"
                    onClick={() => handleApprove(jr.id)}
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                  >
                    Approve
                  </PrimaryButton>
                  <SecondaryButton
                    size="sm"
                    onClick={() => handleReject(jr.id)}
                    leftIcon={<XCircle className="w-3.5 h-3.5" />}
                  >
                    Reject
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
